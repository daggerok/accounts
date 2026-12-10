/// <reference types="bun" />
/// <reference types="node" />
import { expect, test } from 'bun:test';
import { ADP_GAP_MS, ADP_LEAD_FRESH_MS, REENTER_GAP_MS, mayReenter, ADP_OPEN_GAP_MS, RESUME_TRIES, adpAsk, mayLead, adpDue, authPage, mykplanAllowed, mykplanPost, nextResume, resumeTries, shouldOpenTab, isAdpTimeout, timeoutNext, LOGOFF_GAP_MS, mayLeaveLogoff, LOGOFF_TRIPS, LOGOFF_TRIPS_MS, logoffTrips, logoffNext, logoffResume } from './adp-sync';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ADP_ATTEMPT_GAP_MS } from '../shared/sites';
import { planSignin, retryAt } from './signin';

test('only the history form is posted, with the page view state and the window', async () => {
  expect(mykplanAllowed('/ParticipantSecure_Net/TransactionHistory.aspx')).toBe(true);
  expect(mykplanAllowed('/ParticipantSecure_Net/Contributions.aspx')).toBe(false);
  const calls: Array<{ url: string; method: string; body: string }> = [];
  const fake = async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? 'GET', body: String(init?.body ?? '') });
    return new Response(init?.method === 'POST' ? '<table>answer</table>' : '<input type="hidden" name="__VIEWSTATE" value="vs1">');
  };
  const seen: string[] = [];
  const post = mykplanPost(fake as unknown as typeof fetch, 0, (a, b) => seen.push(`${a}..${b}`));
  const r = await post('2026-10-01', '2026-10-31');
  expect(r.html).toBe('<table>answer</table>');
  expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(['GET /ParticipantSecure_Net/TransactionHistory.aspx', 'POST /ParticipantSecure_Net/TransactionHistory.aspx']);
  const body = new URLSearchParams(calls[1]!.body);
  expect(body.get('__VIEWSTATE')).toBe('vs1');
  expect(body.get('_ctl0:PageContent:TextBoxStartDate')).toBe('10/01/2026');
  expect(seen).toEqual(['2026-10-01..2026-10-31']);
});

test('nothing is posted when the form page is a sign-in or an SSO page', async () => {
  const calls: string[] = [];
  const fake = async (url: string, init?: RequestInit) => { calls.push(init?.method ?? 'GET'); return new Response('<html><head><title>Federation Redirector</title></head></html>'); };
  await expect(mykplanPost(fake as unknown as typeof fetch, 0)('2026-10-01', '2026-10-31')).rejects.toThrow('session ended');
  expect(calls).toEqual(['GET']);
});

test('a page open reads again only after the gap', () => {
  const now = Date.parse('2026-11-30T12:00:00Z');
  expect(adpDue(undefined, now)).toBe(true);
  expect(adpDue(new Date(now - ADP_GAP_MS + 1000).toISOString(), now)).toBe(false);
  expect(adpDue(new Date(now - ADP_GAP_MS).toISOString(), now)).toBe(true);
});

test('a stopped read goes on after the sign-in up to 3 trips in 30 minutes, then the owner is asked', () => {
  const AGE = 30 * 60 * 1000;
  const now = 10 * AGE;
  expect(resumeTries(null, now, AGE)).toBe(0);
  expect(resumeTries({ at: now - 1000 }, now, AGE)).toBe(1); // a mark of the script before: one trip made
  expect(resumeTries({ at: now - 1000, n: 2 }, now, AGE)).toBe(2);
  expect(resumeTries({ at: now - AGE, n: 2 }, now, AGE)).toBe(0); // too old: a new start
  expect(resumeTries('junk', now, AGE)).toBe(0);
  expect(nextResume(0, now)).toEqual({ at: now, n: 1 });
  expect(nextResume(RESUME_TRIES - 1, now)).toEqual({ at: now, n: RESUME_TRIES });
  expect(nextResume(RESUME_TRIES, now)).toBeNull();
});

test('the SSO pages on the way into mykplan are waited on, a mykplan page is not', () => {
  expect(authPage('https://mykplan.adp.com/x', '<p>This page is used to hold your data while you are being authorized</p>')).toBe(true);
  expect(authPage('https://mykplan.adp.com/x', '<title>Federation Redirector</title>')).toBe(true);
  expect(authPage('https://mykplan.adp.com/ISITimeout.aspx', '<p>timed out</p>')).toBe(true);
  expect(authPage('https://mykplan.adp.com/ParticipantSecure_Net/Home.aspx', '<form><input type="hidden" name="__VIEWSTATE"></form>')).toBe(false);
});

test('a read asked by the viewer: read on a fresh page, after a running read, else reload the page first', () => {
  expect(adpAsk({ justLoaded: true, busy: false })).toBe('read');
  expect(adpAsk({ justLoaded: true, busy: true })).toBe('read');
  expect(adpAsk({ justLoaded: false, busy: true })).toBe('queue');
  expect(adpAsk({ justLoaded: false, busy: false })).toBe('reload');
});

test('a mykplan tab is opened only when no ADP tab beats and none was opened in the last 5 minutes', () => {
  const now = 100 * ADP_OPEN_GAP_MS;
  const fresh = 150_000;
  expect(shouldOpenTab({ seen: 0, openedAt: 0, now, fresh })).toBe(true);
  // a tab beat a minute ago (mykplan or the ADP sign-in): none opened
  expect(shouldOpenTab({ seen: now - 60_000, openedAt: 0, now, fresh })).toBe(false);
  // one opened 2 minutes ago that never beat (a page without the script): not again
  expect(shouldOpenTab({ seen: 0, openedAt: now - 120_000, now, fresh })).toBe(false);
  expect(shouldOpenTab({ seen: 0, openedAt: now - ADP_OPEN_GAP_MS - 1, now, fresh })).toBe(true);
  // the owner pressed 👀: a tab opened by a reload a moment ago (and since closed) does not stop it; a live tab does
  expect(shouldOpenTab({ seen: 0, openedAt: now - 120_000, now, fresh, asked: true })).toBe(true);
  expect(shouldOpenTab({ seen: now - 60_000, openedAt: 0, now, fresh, asked: true })).toBe(false);
});

test('one working ADP tab: the lead is taken when free, stale or own, never from a live other tab', () => {
  const now = 10 * ADP_LEAD_FRESH_MS;
  expect(mayLead(null, 'a', now)).toBe(true);
  expect(mayLead({ id: 'a', at: now - 1000 }, 'a', now)).toBe(true);
  expect(mayLead({ id: 'b', at: now - 1000 }, 'a', now)).toBe(false);
  expect(mayLead({ id: 'b', at: now - ADP_LEAD_FRESH_MS }, 'a', now)).toBe(true); // b stopped beating
  expect(mayLead({ id: 'b', at: now + 60_000 }, 'a', now)).toBe(true); // a time from the future is no lead
  expect(mayLead('junk', 'a', now)).toBe(true);
});

test('a fresh mykplan session is tried at most once an hour', () => {
  const now = 10 * REENTER_GAP_MS;
  expect(mayReenter(undefined, now)).toBe(true);
  expect(mayReenter(now - 60_000, now)).toBe(false);
  expect(mayReenter(now - REENTER_GAP_MS, now)).toBe(true);
  expect(mayReenter(now + 60_000, now)).toBe(true); // a time from the future does not block
});

test('a Log Off page held by the guard (and Workforce\'s) moves only when a read is wanted', () => {
  expect(isAdpTimeout('/ParticipantNonSecure_Net/ISITimeout.html')).toBe(true);
  expect(isAdpTimeout('/ParticipantNonSecure_Net/ISIlogout.html')).toBe(true); // "You have successfully logged off" (owner 2026-12-05)
  expect(isAdpTimeout('/ParticipantNonSecure_Net/Other.html')).toBe(false);
  // to the start page at most once in 10 minutes: no sign-in round and round when mykplan logs off again at once
  const at = Date.parse('2026-12-05T12:00:00Z');
  expect(mayLeaveLogoff(null, at)).toBe(true);
  expect(mayLeaveLogoff(at - LOGOFF_GAP_MS + 1000, at)).toBe(false);
  expect(mayLeaveLogoff(at - LOGOFF_GAP_MS, at)).toBe(true);
  expect(mayLeaveLogoff(at + 60_000, at)).toBe(true); // a clock set back
  expect(isAdpTimeout('/ParticipantSecure_Net/participant/Home')).toBe(false);
  expect(timeoutNext({ asked: true, watching: false, due: false })).toBe('enter');
  expect(timeoutNext({ asked: false, watching: true, due: true })).toBe('enter');
  expect(timeoutNext({ asked: false, watching: true, due: false })).toBe('wait');
  expect(timeoutNext({ asked: false, watching: false, due: true })).toBe('wait');
});

// owner 2026-12-07: "you must always do refreshes and keep it open active"
test('days still missing in the daily table count as due: the timed-out tab enters at once while 👀 is on', () => {
  expect(timeoutNext({ asked: false, watching: true, due: false, filling: true })).toBe('enter');
  expect(timeoutNext({ asked: false, watching: true, due: false, filling: false })).toBe('wait');
  // 👀 off: nothing changes, only an ask of the viewer enters
  expect(timeoutNext({ asked: false, watching: false, due: false, filling: true })).toBe('wait');
  expect(timeoutNext({ asked: true, watching: false, due: false, filling: true })).toBe('enter');
  // the backfill alone carries no read mark: the signed-in page runs its next part on load without reading the history again
  expect(logoffResume({ kept: false, asked: false, watching: true, due: false, filling: true })).toBe('none');
  expect(logoffResume({ kept: false, asked: false, watching: true, due: true, filling: true })).toBe('mark');
  expect(logoffResume({ kept: true, asked: false, watching: true, due: false, filling: true })).toBe('keep');
});

// tracker F29, owner 2026-12-07: "after login we saw that page on a screen and nothing else has happened"
const T0 = Date.parse('2026-12-07T15:00:00Z');
const MIN = 60_000;

test('the Log Off page goes to the start page at once, with no read due and no ask', () => {
  // before: an idle tab waited on ISITimeout.html until the hourly read; now the first trip is free
  expect(logoffNext({ trips: null, now: T0, downUntil: null })).toEqual({ next: 'go', trips: [T0] });
  // the single time kept by 0.1.113 and before counts as one trip, so one more goes
  expect(logoffNext({ trips: T0 - MIN, now: T0, downUntil: null })).toEqual({ next: 'go', trips: [T0 - MIN, T0] });
  // and no read is asked for it: the signed-in page reads only what is due
  expect(logoffResume({ kept: false, asked: false, watching: true, due: false })).toBe('none');
  expect(logoffResume({ kept: false, asked: false, watching: false, due: true })).toBe('none');
});

test('a read wanted on the Log Off page rides along; a stopped read keeps its own mark', () => {
  expect(logoffResume({ kept: false, asked: true, watching: false, due: false })).toBe('mark');
  expect(logoffResume({ kept: false, asked: false, watching: true, due: true })).toBe('mark');
  // the 401k read that ended in the sign-in and landed here: its mark and its trip count stay as they are
  expect(logoffResume({ kept: true, asked: false, watching: false, due: false })).toBe('keep');
});

test('the loop guard: at most two trips in 10 minutes, then the page waits until the oldest leaves the window', () => {
  expect(LOGOFF_TRIPS).toBe(2);
  expect(LOGOFF_TRIPS_MS).toBe(10 * MIN);
  const trips = [T0, T0 + MIN];
  expect(logoffNext({ trips, now: T0 + 2 * MIN, downUntil: null })).toEqual({ next: 'wait', at: T0 + 10 * MIN, why: 'loop' });
  expect(logoffNext({ trips, now: T0 + 10 * MIN - 1, downUntil: null }).next).toBe('wait');
  expect(logoffNext({ trips, now: T0 + 10 * MIN, downUntil: null })).toEqual({ next: 'go', trips: [T0 + MIN, T0 + 10 * MIN] });
});

test('the trips kept: only numbers inside the window, oldest first, never more than the guard needs', () => {
  expect(logoffTrips(null, T0)).toEqual([]);
  expect(logoffTrips('junk', T0)).toEqual([]);
  expect(logoffTrips([T0 - 11 * MIN, 'x', NaN, T0 - 2 * MIN, T0 - 5 * MIN], T0)).toEqual([T0 - 5 * MIN, T0 - 2 * MIN]);
  expect(logoffTrips([T0 - 3 * MIN, T0 - 2 * MIN, T0 - MIN], T0)).toEqual([T0 - 2 * MIN, T0 - MIN]);
  // a time ahead of now (a clock set back) does not hold the page
  expect(logoffTrips([T0 + MIN, T0 + 2 * MIN], T0)).toEqual([]);
});

test('ADP down for maintenance: the Log Off page waits for its end, the trips are not used up', () => {
  expect(logoffNext({ trips: null, now: T0, downUntil: T0 + 30 * MIN })).toEqual({ next: 'wait', at: T0 + 30 * MIN, why: 'down' });
  expect(logoffNext({ trips: null, now: T0 + 30 * MIN, downUntil: T0 + 30 * MIN })).toEqual({ next: 'go', trips: [T0 + 30 * MIN] });
});

test('a sign-in that lands on the Log Off page goes on, and the saved password is still sent at most twice', () => {
  // flow (b), the owner's case, played with the rules of each page and the time injected
  let trips: unknown = null;
  let marks = { flowAt: 0, passAt: 0 };
  let unconfirmed = 0;
  const logoff = (now: number) => { const s = logoffNext({ trips, now, downUntil: null }); if (s.next === 'go') trips = s.trips; return s; };
  const signin = (now: number): 'typed' | number | null => {
    const plan = planSignin(marks, now, ADP_ATTEMPT_GAP_MS);
    if (plan.user && plan.pass) { marks = { flowAt: now, passAt: now }; unconfirmed += 1; return 'typed'; }
    return retryAt(marks, now, ADP_ATTEMPT_GAP_MS, unconfirmed); // reload then, or null: the owner signs in
  };
  // the idle tab is sent to ISITimeout.html: to the start page at once, which sends to the sign-in
  expect(logoff(T0).next).toBe('go');
  expect(signin(T0 + 20_000)).toBe('typed');
  // mykplan lands the signed-in tab on ISITimeout.html again: it does not stay there
  expect(logoff(T0 + MIN).next).toBe('go');
  // the start page asks for the sign-in again: no second password inside the gap, a reload at its end
  expect(signin(T0 + MIN + 20_000)).toBe(T0 + 20_000 + ADP_ATTEMPT_GAP_MS);
  expect(signin(T0 + 20_000 + ADP_ATTEMPT_GAP_MS)).toBe('typed');
  // landed on the Log Off page once more: the first two trips left the window, so it goes
  expect(logoff(T0 + 11 * MIN).next).toBe('go');
  // two passwords with no signed-in page after them: the sign-in waits for the owner
  expect(signin(T0 + 11 * MIN + 20_000)).toBeNull();
  expect(unconfirmed).toBe(2);
});

test('an idle tab of a working session: every timeout goes to the start page, one trip each', () => {
  // flow (a): ADP ends an idle session after ~22 minutes, the signed-in page that follows confirms the login
  let trips: unknown = null;
  for (let i = 0; i < 6; i++) {
    const s = logoffNext({ trips, now: T0 + i * 25 * MIN, downUntil: null });
    expect(s.next).toBe('go');
    if (s.next === 'go') trips = s.trips;
  }
});

test('the Log Off page only navigates: no request to ADP, no login read, the start page right away', () => {
  const main = readFileSync(join(__dirname, 'mykplan.ts'), 'utf8');
  const body = /\nexport function onAdpTimeout\(\): void \{[\s\S]*?\n\}\n/.exec(main)![0];
  // the first look runs on load, not only on an ask or the hourly tick
  expect(body).toContain('leave(!!freshCommand(gmGet<string | null>(ADP_COMMAND_KEY, null), Date.now()));');
  expect(body).toContain('logoffNext({');
  expect(body).toContain('location.href = MYKPLAN_ROOT;');
  // a read wanted is asked only while the guard holds the page
  expect(body).toContain("if (held && timeoutNext({ asked, watching, due, filling }) !== 'enter') return;");
  // read only: no fetch, no post, no new tab, and the saved login is never touched here
  expect(body).not.toMatch(/\bfetch\b|mykplanPost|GM_xmlhttpRequest|gmOpenTab|window\.open|LOGIN_KEY|k\.login|\.pass\b/);
});

test('👀 keeps the ADP tabs alive: a GET of the same mykplan page, a reload of Workforce, a closed mykplan tab opened by one viewer', () => {
  const read = (f: string) => readFileSync(join(__dirname, f), 'utf8');
  const mykplan = /\nexport function onMykplan\(\): void \{[\s\S]*?\n\}\n/.exec(read('mykplan.ts'))![0];
  expect(mykplan).toContain('keepAliveDue({ watching: watching(), lead: adpLeads(), busy,');
  expect(mykplan).toContain('location.replace(keepAliveUrl(location.href));');
  expect(mykplan).toContain("act('mykplan', SCOPE_401K, 'keep-alive reload'");
  const workforce = /\nexport function onWorkforce\(\): void \{[\s\S]*?\n\}\n/.exec(read('workforce.ts'))![0];
  expect(workforce).toContain('keepAliveDue({ watching: watching(), lead: true, busy,');
  const viewer = /\nexport function onViewer\(\): void \{[\s\S]*?\n\}\n/.exec(read('viewer-bridge.ts'))![0];
  expect(viewer).toContain('viewerOpens(gmGet<unknown>(VIEWER_SEEN_KEY, null), me)');
  expect(viewer).toContain('if (!(await openAdpTab())) return;'); // shouldOpenTab and ADP_OPEN_GAP_MS hold, never asked=true
});
