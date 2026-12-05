/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { ADP_GAP_MS, ADP_LEAD_FRESH_MS, REENTER_GAP_MS, mayReenter, ADP_OPEN_GAP_MS, RESUME_TRIES, adpAsk, mayLead, adpDue, authPage, mykplanAllowed, mykplanPost, nextResume, resumeTries, shouldOpenTab, isAdpTimeout, timeoutNext, LOGOFF_GAP_MS, mayLeaveLogoff } from './adp-sync';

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

test('the timed-out tab goes to the entry when a read is wanted, else waits on the Log Off page', () => {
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
