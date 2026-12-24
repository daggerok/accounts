/// <reference lib="esnext" />
// The ADP 401k on mykplan (roles mykplan, adpTimeout and sorry): the history read month by month into adp_mykplan_* tabs,
// the timed-out page and ADP's maintenance page
import { nyDay, clock, localToday } from '../shared/dates';
import { mountBadge } from './badge';
import { act, audited } from './audit';
import { parseSessionLives } from './session-life';
import { KEEP_ALIVE_TICK_MS, keepAliveDue, keepAliveMs, keepAliveText, keepAliveUrl } from './keep-alive';
import { SCOPE_401K, SCOPE_ADP, SCOPE_PAY } from '../shared/action-log';
import { freshCommand } from './command';
import { ADP_KEY, gmDelete, gmGet, gmSet, gmWatch } from './gm';
import { ADP_FILL_GAP_MS, DAY_TRIES, NoPriceDay, SessionEnded, SiteTrouble, missingDays, parseAdpStore, readAdpDays, readAdpHistory, seedDays, type AdpStore } from '../shared/adp/mykplan';
import { LOGOFF_TRIPS, adpAsk, adpDue, authPage, logoffNext, logoffResume, mayReenter, timeoutNext, mykplanPost, nextResume, resumeTries } from './adp-sync';
import { WORKFORCE_URL } from './header';
import { MYKPLAN_ROOT } from '../shared/sites';
import { DOWN_RETRY_MS, downNoticeDue, downSite, downUntil, parseDown, probe, sorryNext, withDown, type Down } from './adp-down';
import { WATCH_KEY } from './watch';
import { DUE_TICK_MS } from './schedule';
import { NOTIFY_KEY } from '../shared/notice';
import { readAdpDaily } from './sheets-gm';
import { adpGaps, adpDaysDone, adpDaysStart, adpLogoffLoop, adpMaintenance, adpRead, adpSiteDown, jobFailed } from '../shared/notice-words';
import { VERSION, ADP_RESUME_KEY, ADP_COMMAND_KEY, ADP_RELOAD_KEY, ADP_TAB_KEY, ADP_REENTER_KEY, ADP_LOGOFF_KEY, WORKFORCE_TAB_KEY, WORKFORCE_OPENED_KEY, ADP_LIFE_KEY, MYKPLAN_SIGNED_KEY, ADP_DOWN_KEY, ADP_DOWN_NOTICED_KEY, ADP_SORRY_LEFT_KEY, panelHooks, followPanel, RESUME_MAX_AGE_MS, loginWorked, beatTab, adpLeads, beatAdpTab, spareAdpTab, downNow, siteWorks, openWorkforceTab, lastProblem, report, time, download, loginHooks, announceNotice, failedJob, adpWriter, writeAdpSet, markAlive, countLife } from './common';


// the ADP 401k history on mykplan (owner 2026-11-30): read month by month, kept here, written to adp_mykplan_* tabs.
// Writes go to the pinned spreadsheet only (pin.ts), like the Fidelity sets
export function onMykplan(): void {
  // ADP's SSO pages on the way in (and a sign-in or timeout page) are under this host too: wait for the page after them,
  // keep the mark of a stopped read for it (it was used up here, so the read gave up after one sign-in)
  if (authPage(location.href, document.documentElement.outerHTML)) {
    const badge = audited(mountBadge(VERSION, () => {}, loginHooks('adp'), 'adp', panelHooks()), () => 'mykplan sign-in', SCOPE_401K);
    followPanel(badge);
    badge.status('signing in to mykplan: the 401k read goes on after it');
    beatAdpTab();
    return;
  }
  loginWorked('adp');
  siteWorks('mykplan'); // a maintenance kept for mykplan is over (onSorry)
  // a signed-in mykplan page: a Workforce sign-in tab that waits for it goes to the Workforce start page (onWorkforceSignin)
  gmSet(MYKPLAN_SIGNED_KEY, Date.now());
  markAlive(ADP_LIFE_KEY); // a signed-in page loaded: the session was active now
  // this tab is open (👀 in the viewer does not open another one) and, if no other ADP tab works, the working one; a tab
  // that takes over later reads at once and takes an ask left waiting
  beatAdpTab((lead) => { if (lead) { void run(false); takeAdpCommand(gmGet<string | null>(ADP_COMMAND_KEY, null), true); } });
  let busy = false;
  let again = false; // a read asked while one runs: one more right after it, so the newest ask is never lost
  const watching = () => gmGet<boolean>(WATCH_KEY, false) === true;
  const notifying = () => gmGet<boolean>(NOTIFY_KEY, false) === true;
  // the same buttons as the viewer and the Fidelity panel (owner 2026-11-30: "same icons like viewer"): 👀 and 🔔 are
  // the one switch each that the viewer shows; 👀 on: this tab reads the 401k history again every hour while it is open
  const badge = audited(mountBadge(VERSION, (a) => {
    if (a === 'watch') gmSet(WATCH_KEY, !watching());
    if (a === 'notify') gmSet(NOTIFY_KEY, !notifying());
    if (a === 'json') { const saved = gmGet<string | null>(ADP_KEY, null); if (saved) download(`accounts-adp-401k-${localToday()}.json`, saved); }
  }, loginHooks('adp'), 'adp', panelHooks()), () => 'mykplan', SCOPE_401K);
  followPanel(badge);
  badge.watching(watching());
  badge.notifying(notifying());
  gmWatch(WATCH_KEY, () => badge.watching(watching()));
  gmWatch(NOTIFY_KEY, () => badge.notifying(notifying()));
  // The store to the adp_mykplan_* tabs. A store without its daily rows (a reinstall, a reset) first reads them back from
  // the tab once (seedDays), with the same spreadsheet and token as the write: the whole-tab write never replaces the
  // tab's days with fewer. A failed write is told as one and never stops the read (common.ts adpWriter)
  const storedAdp = (): AdpStore | null => parseAdpStore(gmGet<string>(ADP_KEY, ''));
  const saveAdp = adpWriter('adp', badge, async (sheet) => {
    let store = storedAdp();
    if (!store) return false;
    if (!store.fill?.seeded) {
      const days = await readAdpDaily(sheet.g, sheet.fetcher);
      // the copy as it is after that read: a history read may have stored a newer one meanwhile
      store = seedDays(storedAdp() ?? store, days);
      gmSet(ADP_KEY, JSON.stringify(store));
    }
    return writeAdpSet('adp', { ds: null, store: null, adp: store }, badge, 'adp_mykplan_transactions', sheet);
  });
  // the stored copy to the sheet; returns that copy, seeded when the write got that far
  const write = async (adp: AdpStore, quiet = false): Promise<AdpStore> => { await saveAdp(quiet); return storedAdp() ?? adp; };
  // The past days of the 401k (owner 2026-12-07: every trading day since the first money, on autopilot): one part of
  // the missing days after each run, at most one part per 10 minutes (shared/adp/mykplan.ts readAdpDays); the store is
  // kept every 5 days, the sheet written once per part. A sign-in page or the empty price day throw as in the history read
  const fillDays = async (from: AdpStore): Promise<void> => {
    // only after the tab's days were read back (write): mykplan is never asked for a day the sheet already holds
    if (!from.fill?.seeded) return;
    const days = await readAdpDays(from, mykplanPost(fetch), {
      save: (s) => { gmSet(ADP_KEY, JSON.stringify(s)); },
      seen: (day, done, total) => badge.status(`401k daily balances: reading ${day}, ${done} of ${total} days…`),
      notice: (kind, n, since) => announceNotice('ok', kind === 'start' ? adpDaysStart(n, since) : adpDaysDone(n, since), 'adp'),
    });
    days.gaveUp.forEach((d) => act('mykplan', SCOPE_401K, '401k day left out', 'warning', `${d}: no usable answer in ${DAY_TRIES} runs, left out of the daily table`));
    if (days.asked) {
      markAlive(ADP_LIFE_KEY);
      badge.status(days.stopped
        ? `~401k daily balances: ${days.done} of ${days.total} days\n${days.stopped}: asked again on the next run`
        : `401k daily balances: ${days.done} of ${days.total} days · ${time()}`);
      await write(days.store);
    } else if (days.waited) {
      const next = clock(Date.parse(days.store.fill?.at ?? '') + ADP_FILL_GAP_MS);
      badge.status(`401k daily balances: ${days.done} of ${days.total} days, the next part after ${next}`);
    }
  };
  const run = async (asked: boolean) => {
    if (!adpLeads()) { badge.status('another mykplan tab reads the 401k: this one waits'); return; }
    if (busy) { if (asked) again = true; return; }
    const kept = parseAdpStore(gmGet<string>(ADP_KEY, ''));
    busy = true;
    try {
      // every ask of the viewer (each reload) reads: a read goes on from the last month kept, a few requests (owner
      // 2026-11-30: "its fine to re read something")
      if (!asked && kept && !adpDue(kept.at, Date.now())) {
        badge.status(`401k history: ${kept.rows.length} rows through ${kept.through}, read ${clock(Date.parse(kept.at))} (👀 or a reload of the viewer reads again)`);
        await fillDays(await write(kept, true));
        return;
      }
      const post = mykplanPost(fetch, undefined, (from) => badge.status(`401k history: reading ${from.slice(0, 7)}…`));
      // ADP's day is a New York day: the last day the history asks for
      const read = await readAdpHistory(kept, nyDay(new Date()), post);
      const months = read.months;
      let store = read.store;
      gmSet(ADP_KEY, JSON.stringify(store));
      markAlive(ADP_LIFE_KEY);
      gmSet(MYKPLAN_SIGNED_KEY, Date.now()); // the read went through: the session is alive (a queued ask reloads nothing)
      // the check line of each fund and window (review FIN10, contract adp.balance): a gap is told once, when it is new
      const gaps = read.gaps.map((g) => ({ fund: g.fund, from: g.from, to: g.to, gap: `${g.gap < 0 ? '-' : ''}$${Math.abs(g.gap).toFixed(2)}` }));
      const gapProblem = gaps.length ? `${gaps.length} fund windows do not add up: ${gaps.slice(0, 3).map((g) => `${g.fund} ${g.from}..${g.to} ${g.gap}`).join('; ')}` : '';
      const gapBefore = lastProblem('adp.balance');
      report(['adp.balance'], gapProblem ? [{ id: 'adp.balance', level: 'warning', problem: gapProblem }] : []);
      if (gapProblem && gapProblem !== gapBefore) announceNotice('warning', adpGaps(gaps), 'adp');
      badge.status(`401k history: ${store.rows.length} rows through ${store.through} (${months} months read) · ${time()}${gapProblem ? `\n!${gapProblem}` : ''}`);
      store = await write(store);
      const added = store.rows.length - (kept?.rows.length ?? 0);
      if (!kept || added !== 0 || asked) announceNotice('ok', adpRead(store.rows.length, added), 'adp');
      await fillDays(store);
    } catch (err) {
      const trip = err instanceof SessionEnded ? nextResume(tries, Date.now()) : null;
      if (trip) {
        // a page load passes ADP's SSO pages that fetch cannot, and signs in with the saved login when there is one:
        // mykplan opens again and the read goes on from where it stopped. A few trips in 30 minutes, then the owner
        gmSet(ADP_RESUME_KEY, trip);
        badge.status('!the mykplan session ended: opening mykplan again, the read goes on by itself');
        location.href = MYKPLAN_ROOT; // the start page: it sends to the sign-in, then back (entry.ts)
      } else if ((err instanceof NoPriceDay || err instanceof SiteTrouble) && mayReenter(gmGet<unknown>(ADP_REENTER_KEY, null), Date.now())) {
        // a half-dead session looks like this: mykplan's entry builds a fresh one (or sends to the sign-in, which the saved
        // login passes), and the read goes on after it; once an hour at most (adp-sync.ts mayReenter)
        gmSet(ADP_REENTER_KEY, Date.now());
        gmSet(ADP_RESUME_KEY, nextResume(0, Date.now()));
        badge.status('401k history: mykplan answers as if its session were gone: opening it again for a fresh session…');
        location.href = MYKPLAN_ROOT;
      } else if (err instanceof NoPriceDay || err instanceof SiteTrouble) {
        // the site's side, not an error of the read: said on the panel only, the kept history stays, the next ask or the
        // hourly read tries again (owner 2026-11-30: "we must fix that", the red notice came on every ask)
        badge.status(`401k history: ${err.message} · ${time()}`);
        announceNotice('warning', adpSiteDown(err instanceof NoPriceDay ? 'noPrice' : 'trouble'), 'adp');
      } else if (err instanceof SessionEnded) { badge.status('!the mykplan session keeps ending: log in to mykplan, then reload the viewer'); announceNotice('warning', jobFailed('adp', err), 'adp'); } else { badge.status(`!401k history: ${err instanceof Error ? err.message : String(err)}`.slice(0, 200)); failedJob('adp', err, 'adp'); }
    } finally {
      busy = false;
      if (again) { again = false; void run(true); }
    }
  };
  // back from a sign-in that a stopped read asked for: read at once
  const tries = resumeTries(gmGet<unknown>(ADP_RESUME_KEY, null), Date.now(), RESUME_MAX_AGE_MS);
  gmDelete(ADP_RESUME_KEY);
  // reloaded for a read of the viewer (below); a sign-in on the way keeps the mark, so it counts for 30 minutes
  const reloaded = resumeTries(gmGet<unknown>(ADP_RELOAD_KEY, null), Date.now(), RESUME_MAX_AGE_MS) > 0;
  gmDelete(ADP_RELOAD_KEY);
  setTimeout(() => void run(tries > 0 || reloaded), 1500);
  // the mykplan sign-in succeeded (this page is signed in): ADP Workforce opens third, from the working tab, when a read
  // is wanted (owner 2026-12-03: "workforce needs to be opened only after mykplan login success"); same ADP sign-in, so
  // it lands signed in. Never in parallel with the sign-in: the tabs that wait on it never get here
  const askedAtLoad = tries > 0 || reloaded || !!freshCommand(gmGet<string | null>(ADP_COMMAND_KEY, null), Date.now());
  setTimeout(() => void openWorkforceTab({ lead: adpLeads(), watching: watching(), asked: askedAtLoad }), 2000);
  // a reload of the viewer asks this tab to read too (owner 2026-11-30: "will we login if logouted on my viewer refresh
  // to read the data"): an open tab reloads first, like Fidelity, and reads after the load; a session that ended opens
  // mykplan again, which signs in with the saved login and reads on
  const takeAdpCommand = (raw: unknown, justLoaded: boolean) => {
    // the working tab takes the ask; a waiting one leaves it for that tab
    if (!freshCommand(raw, Date.now()) || !adpLeads()) return;
    gmDelete(ADP_COMMAND_KEY);
    const next = adpAsk({ justLoaded, busy });
    if (next === 'read') void run(true);
    else if (next === 'queue') again = true;
    else { gmSet(ADP_RELOAD_KEY, { at: Date.now() }); badge.status('read asked from the viewer: reloading mykplan…'); location.reload(); }
  };
  takeAdpCommand(gmGet<string | null>(ADP_COMMAND_KEY, null), true);
  gmWatch(ADP_COMMAND_KEY, (raw) => takeAdpCommand(raw, false));
  // 👀 on: the history again every hour while this tab is open
  setInterval(() => { if (watching()) void run(false); }, DUE_TICK_MS);
  // 👀 on: the working tab loads its page again before the session would time out (keep-alive.ts; owner 2026-12-07:
  // "you must always do refreshes and keep it open active"), never while a read or a part of days runs; the load reads
  // what is due and goes on with the daily table, as any load does
  const loadedAt = Date.now();
  let usedAt = 0;
  const used = () => { usedAt = Date.now(); };
  ['pointerdown', 'keydown'].forEach((e) => window.addEventListener(e, used, true));
  setInterval(() => {
    const lives = parseSessionLives(gmGet<string | null>(ADP_LIFE_KEY, null)).lives;
    if (!keepAliveDue({ watching: watching(), lead: adpLeads(), busy, loadedAt, usedAt, now: Date.now(), period: keepAliveMs(lives) })) return;
    act('mykplan', SCOPE_401K, 'keep-alive reload', 'ok', keepAliveText(lives));
    location.replace(keepAliveUrl(location.href)); // a GET of the same page, never a form sent again
  }, KEEP_ALIVE_TICK_MS);
}

// mykplan's Log Off page (owner 2026-12-07, F29: "after login we saw that page on a screen and nothing else has
// happened ... we must fix it!"): the tab goes to mykplan's start page at once, also when a sign-in itself landed here;
// the start page signs in with the saved login when the session is gone (onLogin keeps its own limits on passwords).
// At most LOGOFF_TRIPS trips in 10 minutes (adp-sync.ts logoffNext): then the tab stays, says why, and only a read
// wanted later (a reload of the viewer, 👀 and the hourly read due) moves it again once the window is free
export function onAdpTimeout(): void {
  countLife(ADP_LIFE_KEY, 'mykplan session ended', SCOPE_401K);
  const badge = audited(mountBadge(VERSION, () => {}, loginHooks('adp'), 'adp', panelHooks()), () => 'mykplan session ended', SCOPE_401K);
  followPanel(badge);
  badge.status('mykplan ended the session: going to its start page…');
  // an ADP tab is open: the viewer does not open another one, and this one takes the asks
  beatAdpTab();
  let gone = false;
  let held = false; // the loop guard stopped this page: only a read wanted moves it again
  const leave = (asked: boolean) => {
    if (gone) return;
    const now = Date.now();
    const kept = parseAdpStore(gmGet<string>(ADP_KEY, ''));
    const watching = gmGet<boolean>(WATCH_KEY, false) === true;
    const due = !kept || adpDue(kept.at, now);
    // the daily table still lacks days: with 👀 on the backfill counts as due, it never waits for the hourly read
    const filling = missingDays(kept).length > 0;
    if (held && timeoutNext({ asked, watching, due, filling }) !== 'enter') return;
    const down = downNow('mykplan');
    const step = logoffNext({ trips: gmGet<unknown>(ADP_LOGOFF_KEY, null), now, downUntil: down ? down.until : null });
    if (step.next === 'wait') {
      if (step.why === 'down') { badge.status(`~mykplan ended the session and ADP is down for maintenance: the tab goes to its start page after ${clock(step.at)}`); return; }
      badge.status(`!mykplan logged off again after ${LOGOFF_TRIPS} trips to its start page in 10 minutes: the tab stays here; sign in at ${MYKPLAN_ROOT} yourself, or the next read tries again after ${clock(step.at)}`);
      if (!held) { held = true; announceNotice('warning', adpLogoffLoop(clock(step.at)), 'adp'); }
      return;
    }
    gone = true;
    gmSet(ADP_LOGOFF_KEY, step.trips);
    // the ask stays for the signed-in page (takeAdpCommand on load); a stopped read keeps its own mark and its trips
    const resume = logoffResume({ kept: resumeTries(gmGet<unknown>(ADP_RESUME_KEY, null), now, RESUME_MAX_AGE_MS) > 0, asked, watching, due, filling });
    if (resume === 'mark') gmSet(ADP_RESUME_KEY, nextResume(0, now));
    const why = asked ? 'a read asked by the viewer' : resume === 'keep' ? 'a stopped read goes on' : resume === 'mark' ? 'the hourly read is due' : filling && watching ? 'the daily table still misses days' : 'the session ended';
    act('mykplan session ended', SCOPE_401K, 're-entry', 'ok', `to the start page, trip ${step.trips.length} of ${LOGOFF_TRIPS} in 10 min (${why}); it signs in with the saved login when needed`);
    badge.status('mykplan ended the session: going to its start page now (it signs in with the saved login when needed)…');
    // the start page, not the entry: after a Log Off it is the way that gives a fresh session (owner 2026-12-05)
    location.href = MYKPLAN_ROOT;
  };
  // a second mykplan tab the script opened closes here instead of signing in again over the lead's session (spareAdpTab)
  void spareAdpTab().then((spare) => {
    if (spare) return;
    leave(!!freshCommand(gmGet<string | null>(ADP_COMMAND_KEY, null), Date.now()));
    gmWatch(ADP_COMMAND_KEY, (raw) => leave(!!freshCommand(raw, Date.now())));
    setInterval(() => leave(false), DUE_TICK_MS);
  });
}

// ADP's maintenance page (owner 2026-12-05: mykplan sent its tab to sorry.adp.com, "We expect to be available after
// December 5, 2026 6:00 AM Eastern"; adp-down.ts): it beats the ADP tab mark (and Workforce's when the page does not say
// which site), keeps until when the site is down, so neither the viewer nor a mykplan page opens another tab meanwhile,
// says it once per maintenance window, and by itself goes to the site's start page after the time, one try per 10
// minutes (owner: "check if time is passed ... and retry"). The page's own Refresh link is never used (owner: "do not
// click on page u see in the text - its wrong: https://mykplan.origin.adp.com/")
export function onSorry(): void {
  const loadedAt = Date.now();
  const site = downSite(Array.from(document.querySelectorAll('a[href]')).map((a) => (a as HTMLAnchorElement).href));
  const workforce = site === 'workforce';
  if (site !== 'workforce') beatTab(ADP_TAB_KEY);
  if (site !== 'mykplan') beatTab(WORKFORCE_TAB_KEY);
  const name = workforce ? 'ADP Workforce' : site === 'mykplan' ? 'mykplan' : 'ADP';
  const startUrl = workforce ? WORKFORCE_URL : MYKPLAN_ROOT;
  const badge = audited(mountBadge(VERSION, () => {}, null, 'adp', panelHooks()), () => `${name} unavailable`, workforce ? SCOPE_PAY : site === 'mykplan' ? SCOPE_401K : SCOPE_ADP);
  followPanel(badge);
  const when = (ms: number) => new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  // the time on the page, kept for the openers (with no time: down for the next try's gap, renewed while the page is open)
  const read = (): Down => {
    const until = downUntil(document.body ? document.body.innerText : '');
    const down: Down = until !== null ? { until, known: true } : { until: Date.now() + DOWN_RETRY_MS, known: false };
    gmSet(ADP_DOWN_KEY, withDown(parseDown(gmGet<unknown>(ADP_DOWN_KEY, null)), site, down.until, down.known));
    return down;
  };
  let down = read();
  if (downNoticeDue(gmGet<unknown>(ADP_DOWN_NOTICED_KEY, null), site, down.known ? down.until : null)) {
    gmSet(ADP_DOWN_NOTICED_KEY, { site, until: down.known ? down.until : null });
    announceNotice('warning', adpMaintenance(name, down.known ? when(down.until) : null), 'adp');
  }
  let timer: ReturnType<typeof setTimeout> | null = null;
  // looked at again at the time asked, and at least every minute (the kept mark stays fresh)
  const later = (ms: number) => { if (timer) clearTimeout(timer); timer = setTimeout(() => void check(), Math.max(1000, Math.min(ms + 500, 60_000))); };
  let going = false;
  const check = async () => {
    if (going) return;
    down = read();
    const now = Date.now();
    const head = down.known ? `~${name} is down for maintenance until ${when(down.until)}` : `~${name} is down for maintenance for now`;
    const step = sorryNext({ down, loadedAt, leftAt: gmGet<unknown>(ADP_SORRY_LEFT_KEY, null), now });
    if (step.next === 'wait') {
      badge.status(`${head}\nno new ADP tab opens meanwhile; this tab tries ${startUrl} by itself at ${when(step.at)}`);
      later(step.at - now);
      return;
    }
    going = true;
    gmSet(ADP_SORRY_LEFT_KEY, now); // one try per 10 minutes, whatever comes of it
    badge.status(`${head}\ntrying ${startUrl}…`);
    // a start page that does not respond keeps the tab here (no script runs on a browser error page): the next try later
    if ((await probe(startUrl)) === 'timeout') {
      going = false;
      badge.status(`${head}\n~${startUrl} did not respond: the next try at ${when(Date.now() + DOWN_RETRY_MS)}`);
      later(DOWN_RETRY_MS);
      return;
    }
    // after the sign-in: Workforce goes on to Pay & Tax Statements, mykplan reads at once
    if (workforce) gmSet(WORKFORCE_OPENED_KEY, Date.now()); else gmSet(ADP_RESUME_KEY, nextResume(0, Date.now()));
    location.href = startUrl;
  };
  void check();
}
