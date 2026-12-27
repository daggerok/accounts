/// <reference lib="esnext" />
// ADP Workforce Now (roles workforce, workforceLogout and workforceSignin): the pay statements and the W-2 list, its
// logged-out page and its sign-in through mykplan
import { clock, localToday } from '../shared/dates';
import { mountBadge } from './badge';
import { act, audited } from './audit';
import { parseSessionLives } from './session-life';
import { KEEP_ALIVE_TICK_MS, keepAliveDue, keepAliveMs, keepAliveText } from './keep-alive';
import { SCOPE_PAY } from '../shared/action-log';
import { freshCommand } from './command';
import { gmDelete, gmGet, gmSet, gmWatch } from './gm';
import { mayLeaveLogoff, timeoutNext, resumeTries } from './adp-sync';
import { WORKFORCE_URL } from './header';
import { downUntil } from './adp-down';
import { STATEMENTS_PER_RUN, WorkforceSignedOut, parseWorkforceStore, readWorkforce, sameWorkforce, workforceNews } from '../shared/adp/workforce';
import { SSO_GAP_MS, nextRound, ownerNoticeDue, ssoRoundOf, workforceSigninNext, type SsoStep } from './workforce-signin';
import { OPENED_FRESH_MS, SIGNIN_FAILED_WATCH_MS, blankNext, payPageDrawn, redrawNext, WORKFORCE_PAY_HASH, WORKFORCE_READY_MS, adpTrouble, failedNext, goToPayPage, isPayPage, pageFetch, pageWindow, payPageReady, signinFailed, transient, waitFor, workerIdOf, workforceDue, workforceGet, workforcePdf } from './workforce-sync';
import { WATCH_KEY } from './watch';
import { DUE_TICK_MS } from './schedule';
import { NOTIFY_KEY } from '../shared/notice';
import { workforceSigninFailed, workforceTrouble, WORKFORCE_SSO_OWNER, workforceRead, jobFailed } from '../shared/notice-words';
import { VERSION, ADP_COMMAND_KEY, WORKFORCE_KEY, WORKFORCE_TAB_KEY, WORKFORCE_OPENED_KEY, WORKFORCE_COMMAND_KEY, WORKFORCE_RELOAD_KEY, WORKFORCE_LOGOFF_KEY, WORKFORCE_TROUBLE_KEY, WORKFORCE_BLANK_KEY, WORKFORCE_LIFE_KEY, MYKPLAN_SIGNED_KEY, WORKFORCE_SSO_KEY, panelHooks, followPanel, RESUME_MAX_AGE_MS, beatTab, downNow, siteWorks, openAdpTab, time, download, loginHooks, announceNotice, failedJob, adpWriter, writeAdpSet, markAlive, countLife } from './common';


// Workforce's logged-out page (owner 2026-12-05): to the start page (the sign-in, then Pay & Tax Statements) on a fresh
// ask of the viewer or with 👀 on and the hourly read due, at most once in 10 minutes; otherwise it waits and says so
export function onWorkforceLogout(): void {
  countLife(WORKFORCE_LIFE_KEY, 'ADP Workforce logout', SCOPE_PAY);
  beatTab(WORKFORCE_TAB_KEY);
  const badge = audited(mountBadge(VERSION, () => {}, loginHooks('adp'), 'adp', panelHooks()), () => 'ADP Workforce logout', SCOPE_PAY);
  followPanel(badge);
  badge.status('ADP Workforce ended the session: signing in again on the next read (a reload of the viewer, or 👀 hourly)');
  let gone = false;
  const check = (asked: boolean) => {
    if (gone) return;
    const kept = parseWorkforceStore(gmGet<string>(WORKFORCE_KEY, ''));
    const watching = gmGet<boolean>(WATCH_KEY, false) === true;
    if (timeoutNext({ asked, watching, due: !kept || workforceDue(kept.at, Date.now()) }) !== 'enter') return;
    if (!mayLeaveLogoff(gmGet<unknown>(WORKFORCE_LOGOFF_KEY, null), Date.now())) {
      badge.status(`!ADP Workforce logged out again right after the sign-in: open ${WORKFORCE_URL} and sign in, or wait 10 minutes for the next try`);
      return;
    }
    gone = true;
    gmSet(WORKFORCE_LOGOFF_KEY, Date.now());
    act('ADP Workforce logout', SCOPE_PAY, 're-entry', 'ok', `to the start page (${asked ? 'a read asked by the viewer' : 'the hourly read is due'}); the sign-in goes through mykplan`);
    // the ask is taken here; the fresh opening mark sends the signed-in tab to Pay & Tax Statements and reads at once
    gmDelete(WORKFORCE_COMMAND_KEY);
    gmSet(WORKFORCE_OPENED_KEY, Date.now());
    badge.status('signing in to ADP Workforce again for a read…');
    location.href = WORKFORCE_URL;
  };
  check(!!freshCommand(gmGet<string | null>(WORKFORCE_COMMAND_KEY, null), Date.now()));
  gmWatch(WORKFORCE_COMMAND_KEY, (raw) => check(!!freshCommand(raw, Date.now())));
  setInterval(() => check(false), DUE_TICK_MS);
}

// ADP Workforce Now (owner 2026-12-05): on Myself -> Pay -> Pay & Tax Statements the pay statements list, the newest
// statement of each year and the W-2 list, every pay statement with its PDF once, four GETs of the page's own API with its session, READ ONLY
// (shared/adp/workforce.ts, workforce-sync.ts); kept here, written to the adp_workforce_* tabs
export function onWorkforce(): void {
  markAlive(WORKFORCE_LIFE_KEY); // a signed-in Workforce page loaded: the session was active now
  beatTab(WORKFORCE_TAB_KEY);
  const watching = () => gmGet<boolean>(WATCH_KEY, false) === true;
  const notifying = () => gmGet<boolean>(NOTIFY_KEY, false) === true;
  const badge = audited(mountBadge(VERSION, (a) => {
    if (a === 'watch') gmSet(WATCH_KEY, !watching());
    if (a === 'notify') gmSet(NOTIFY_KEY, !notifying());
    if (a === 'json') { const saved = gmGet<string | null>(WORKFORCE_KEY, null); if (saved) download(`accounts-adp-pay-${localToday()}.json`, saved); }
  }, loginHooks('adp'), 'adp', panelHooks()), () => 'ADP Workforce', SCOPE_PAY);
  followPanel(badge);
  badge.watching(watching());
  badge.notifying(notifying());
  gmWatch(WATCH_KEY, () => badge.watching(watching()));
  gmWatch(NOTIFY_KEY, () => badge.notifying(notifying()));
  // Workforce's "Sign In Failed" box (owner 2026-12-05, /theme/index.html: "We could not retrieve your information"): to
  // the start page at once, which goes to the sign-in, then back to Pay & Tax Statements (the fresh opening mark), at
  // most once in 10 minutes (the gap key of the logged-out page) and never while ADP is down for maintenance
  const failedShown = (): boolean => signinFailed(document.body ? document.body.innerText : '');
  let failTold = false;
  let failGone = false;
  const signInAgain = () => {
    if (failGone || !failedShown()) return;
    const now = Date.now();
    const down = downNow('workforce');
    const step = failedNext({ lastAt: gmGet<unknown>(WORKFORCE_LOGOFF_KEY, null), now, downUntil: down ? down.until : null });
    if (step.next === 'wait') {
      badge.status(step.why === 'down'
        ? `~ADP Workforce says "Sign In Failed" and ADP is down for maintenance: the next try at ${clock(step.at)}`
        : `~ADP Workforce says "Sign In Failed" again right after a sign-in: the next try at ${clock(step.at)} (once in 10 minutes)`);
      if (!failTold) { failTold = true; announceNotice('warning', workforceSigninFailed(clock(step.at)), 'adp'); }
      setTimeout(signInAgain, Math.max(1000, step.at - now + 1000));
      return;
    }
    failGone = true;
    gmSet(WORKFORCE_LOGOFF_KEY, now);
    gmSet(WORKFORCE_OPENED_KEY, now); // back on Pay & Tax Statements after the sign-in (goToPayPage), read at once
    if (!failTold) { failTold = true; announceNotice('warning', workforceSigninFailed(null), 'adp'); }
    badge.status('~ADP Workforce says "Sign In Failed": going to its start page to sign in again…');
    location.href = WORKFORCE_URL;
  };
  // the app draws the box late: looked for during the first minute after the load
  void waitFor(failedShown, SIGNIN_FAILED_WATCH_MS).then((seen) => { if (seen) signInAgain(); });
  // a tab the script opened a moment ago that landed on another Workforce page goes to Pay & Tax Statements once
  if (goToPayPage({ hash: location.hash, openedAt: gmGet<number>(WORKFORCE_OPENED_KEY, 0), now: Date.now() })) location.hash = WORKFORCE_PAY_HASH;
  // the page keeps the worker id once its app started, and its title names Pay & Tax Statements once it loaded: wait
  // for both (a slow connection, owner 2026-12-05), at most WORKFORCE_READY_MS, then read with what is there
  const worker = async (): Promise<string> => {
    badge.status('pay statements: waiting for the page to load…');
    await waitFor(() => (workerIdOf(pageWindow()) !== '' && payPageReady(document.title) && document.readyState === 'complete') || failedShown(), WORKFORCE_READY_MS);
    return workerIdOf(pageWindow());
  };
  // a read that failed on the connection or ADP's side (owner 2026-12-05: a blank half loaded page said "Failed to fetch";
  // a full reload showed ADP's own "Something went wrong"): the whole page loads again and the read follows by itself,
  // at once the first time, then at most once in 10 minutes and never during a maintenance (workforce-sync.ts adpTrouble)
  const troubleShown = (): boolean => adpTrouble(document.body ? document.body.innerText : '');
  let troubleTold = false;
  const reloadLater = (err: unknown) => {
    const now = Date.now();
    const down = downNow('workforce');
    const step = failedNext({ lastAt: gmGet<unknown>(WORKFORCE_TROUBLE_KEY, null), now, downUntil: down ? down.until : null });
    const side = troubleShown();
    const why = side ? 'ADP Workforce says "Something went wrong" on its side' : `pay statements: ${err instanceof Error ? err.message : String(err)}`.slice(0, 120);
    if (step.next === 'go') {
      gmSet(WORKFORCE_TROUBLE_KEY, now);
      gmSet(WORKFORCE_OPENED_KEY, now); // the reloaded page reads at once
      badge.status(`~${why}: reloading the whole page, the read goes on by itself`);
      location.reload();
      return;
    }
    const next = clock(step.at);
    badge.status(`~${why}: the page reloads at ${next} and reads again (once in 10 minutes)`);
    if (!troubleTold) { troubleTold = true; announceNotice('warning', workforceTrouble(side, next), 'adp'); }
    setTimeout(() => reloadLater(err), Math.max(1000, step.at - now + 1000));
  };
  let busy = false;
  let again = false;
  // the stored copy to the sheet, apart from the read: a failed write is told as one (common.ts adpWriter)
  const save = adpWriter('workforce', badge, async (sheet) => {
    const store = parseWorkforceStore(gmGet<string>(WORKFORCE_KEY, ''));
    return !!store && writeAdpSet('workforce', { ds: null, store: null, workforce: store }, badge, 'adp_workforce_pay, adp_workforce_w2, adp_workforce_statements, adp_workforce_deductions', sheet);
  });
  // a page that read fine but drew nothing (owner 2026-12-07: only the title, a reload showed My Pay and Tax Statements)
  // loads again without a new read: after the read, and when the owner switches to the tab (workforce-sync.ts redrawNext)
  const loadedAt = Date.now();
  const drawn = (): boolean => payPageDrawn(document.body ? document.body.innerText : '');
  const redraw = (seen: boolean) => {
    if (busy || !isPayPage(location.hash) || failedShown()) return;
    const down = downNow('workforce');
    if (redrawNext({ drawn: drawn(), seen, lastAt: gmGet<unknown>(WORKFORCE_BLANK_KEY, null), now: Date.now(), downUntil: down ? down.until : null }) !== 'reload') return;
    gmSet(WORKFORCE_BLANK_KEY, Date.now());
    badge.status('~pay statements: the page drew nothing: loading it again (the read is done, no new read)');
    location.reload();
  };
  const checkDrawn = () => void waitFor(drawn, WORKFORCE_READY_MS).then((ok) => { if (!ok) redraw(false); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - loadedAt > WORKFORCE_READY_MS) redraw(true);
  });
  const run = async (asked: boolean) => {
    if (!isPayPage(location.hash)) { badge.status('open Myself -> Pay -> Pay & Tax Statements: the pay statements are read there'); return; }
    if (busy) { if (asked) again = true; return; }
    const kept = parseWorkforceStore(gmGet<string>(WORKFORCE_KEY, ''));
    if (!asked && kept && !workforceDue(kept.at, Date.now())) {
      badge.status(`pay statements: ${kept.years.length} years, read ${clock(Date.parse(kept.at))} (👀 or a reload of the viewer reads again)`);
      await save(true);
      checkDrawn();
      return;
    }
    busy = true;
    try {
      const id = await worker();
      // the "Sign In Failed" box: no read and no "changed" notice, signInAgain takes the page
      if (failedShown()) { badge.status('~ADP Workforce says "Sign In Failed": signing in again from its start page'); return; }
      // a page that stayed blank loads again by itself (workforce-sync.ts blankNext), the read follows at once
      const down = downNow('workforce');
      if (blankNext({ id, failed: false, lastAt: gmGet<unknown>(WORKFORCE_BLANK_KEY, null), now: Date.now(), downUntil: down ? down.until : null }) === 'reload') {
        gmSet(WORKFORCE_BLANK_KEY, Date.now());
        gmSet(WORKFORCE_OPENED_KEY, Date.now());
        badge.status('~pay statements: the page stayed blank for 30 seconds: loading it again, the read goes on by itself');
        location.reload();
        return;
      }
      if (!id) throw new Error('ADP Workforce changed: the page gives no worker id (globalContextObject)');
      const { store, statements } = await readWorkforce(workforceGet(pageFetch()), id, kept, new Date().toISOString(), (step) => badge.status(`pay statements: reading the ${step}…`), STATEMENTS_PER_RUN, workforcePdf(pageFetch()));
      const raw = JSON.stringify(store);
      const changed = !kept || !sameWorkforce(kept, store);
      gmSet(WORKFORCE_KEY, raw);
      markAlive(WORKFORCE_LIFE_KEY);
      gmDelete(WORKFORCE_RELOAD_KEY);
      siteWorks('workforce'); // a maintenance kept for Workforce is over (onSorry)
      badge.status(`pay statements: ${store.years.length} years (${statements} statements read), W-2: ${store.w2.length} · ${time()}`);
      const saved = await save();
      if (asked || saved || changed) announceNotice('ok', workforceRead(workforceNews(kept, store), store.years.length, store.w2.length), 'adp');
      checkDrawn();
    } catch (err) {
      if (err instanceof WorkforceSignedOut && resumeTries(gmGet<unknown>(WORKFORCE_RELOAD_KEY, null), Date.now(), RESUME_MAX_AGE_MS) === 0) {
        // a load of the page passes ADP's sign-in (shared session; a form there asks mykplan to sign in first,
        // onWorkforceSignin) and comes back: once per 30 minutes
        gmSet(WORKFORCE_RELOAD_KEY, { at: Date.now(), n: 1 });
        badge.status('!the Workforce session ended: loading the page again, the read goes on by itself');
        gmSet(WORKFORCE_OPENED_KEY, Date.now()); // back on Pay & Tax Statements after the start page and the sign-in
        location.href = WORKFORCE_URL;
        return;
      }
      if (transient(err)) { reloadLater(err); return; }
      badge.status(`!pay statements: ${err instanceof Error ? err.message : String(err)}`.slice(0, 200));
      if (err instanceof WorkforceSignedOut) announceNotice('warning', jobFailed('workforce', err), 'adp');
      else failedJob('workforce', err, 'adp');
    } finally {
      busy = false;
      if (again) { again = false; void run(true); }
    }
  };
  // back after a reload for an ended session, or opened for a read of the viewer: read at once
  const reloaded = resumeTries(gmGet<unknown>(WORKFORCE_RELOAD_KEY, null), Date.now(), RESUME_MAX_AGE_MS) > 0;
  const takeCommand = (raw: unknown): boolean => {
    if (!freshCommand(raw, Date.now())) return false;
    gmDelete(WORKFORCE_COMMAND_KEY);
    return true;
  };
  const askedAtLoad = takeCommand(gmGet<string | null>(WORKFORCE_COMMAND_KEY, null));
  setTimeout(() => void run(reloaded || askedAtLoad || Date.now() - gmGet<number>(WORKFORCE_OPENED_KEY, 0) < OPENED_FRESH_MS), 3000);
  gmWatch(WORKFORCE_COMMAND_KEY, (raw) => { if (takeCommand(raw)) void run(true); });
  // the app changes pages without a reload: arriving on Pay & Tax Statements reads when due
  window.addEventListener('hashchange', () => { if (isPayPage(location.hash)) void run(false); });
  // 👀 on: again every hour while this tab is open
  setInterval(() => { if (watching()) void run(false); }, DUE_TICK_MS);
  // 👀 on: the page loads again before the Workforce session would time out (keep-alive.ts), never while it reads
  let usedAt = 0;
  const used = () => { usedAt = Date.now(); };
  ['pointerdown', 'keydown'].forEach((e) => window.addEventListener(e, used, true));
  setInterval(() => {
    const lives = parseSessionLives(gmGet<string | null>(WORKFORCE_LIFE_KEY, null)).lives;
    if (!keepAliveDue({ watching: watching(), lead: true, busy, loadedAt, usedAt, now: Date.now(), period: keepAliveMs(lives) })) return;
    act('ADP Workforce', SCOPE_PAY, 'keep-alive reload', 'ok', keepAliveText(lives));
    location.reload();
  }, KEEP_ALIVE_TICK_MS);
}

// ADP's sign-in of Workforce (role.ts workforceSignin): the Workforce tab of the script waits here for a sign-in. It beats
// the Workforce mark, so no other Workforce tab opens while it is open (owner 2026-12-05: three "Sign in | WF..." tabs).
// The saved login of the 401k is never typed here (mykplan-adp review 2026-11-22: only the 401k's own sign-in). When a read
// is wanted (the script opened the tab a moment ago: the start page, Sign In Failed or the logged-out page; or the viewer
// asked), mykplan signs in first and this tab then goes to the Workforce start page: the session is shared (owner
// 2026-12-05, option b; workforce-signin.ts). The form again right after that: the owner signs in
export function onWorkforceSignin(): void {
  beatTab(WORKFORCE_TAB_KEY);
  const badge = audited(mountBadge(VERSION, () => {}, null, 'adp', panelHooks()), () => 'ADP Workforce sign-in', SCOPE_PAY);
  followPanel(badge);
  const IDLE = '~ADP Workforce asks to sign in: the pay statements are read after it (the saved login is typed only on the 401k sign-in)';
  badge.status(IDLE);
  let shown: SsoStep | null = null;
  let gone = false;
  const check = () => {
    if (gone) return;
    const now = Date.now();
    const round = ssoRoundOf(gmGet<unknown>(WORKFORCE_SSO_KEY, null));
    const asked = !!freshCommand(gmGet<string | null>(WORKFORCE_COMMAND_KEY, null), now);
    const wanted = asked || now - gmGet<number>(WORKFORCE_OPENED_KEY, 0) < OPENED_FRESH_MS;
    const step = workforceSigninNext({ wanted, round, mykplanAt: gmGet<number>(MYKPLAN_SIGNED_KEY, 0), now });
    if (step === 'ask') {
      // mykplan signs in with the saved login on its own 401k sign-in: an open mykplan tab takes the ask (it reloads and
      // reads), and with none open one opens at mykplan's start page (one tab per site, never during a maintenance)
      gmSet(WORKFORCE_SSO_KEY, nextRound(round, step, now));
      if (asked) gmDelete(WORKFORCE_COMMAND_KEY); // taken here: the read follows once the tab is on Workforce
      gmSet(ADP_COMMAND_KEY, JSON.stringify({ mode: 'sync', at: now }));
      void openAdpTab(true);
      badge.status('~ADP Workforce asks to sign in: mykplan signs in first (the saved login is typed there), then this tab goes on to Workforce');
      shown = 'wait';
      return;
    }
    if (step === 'go') {
      gone = true;
      gmSet(WORKFORCE_SSO_KEY, nextRound(round, step, now));
      gmSet(WORKFORCE_OPENED_KEY, now); // on to Pay & Tax Statements after the start page, read at once (goToPayPage)
      badge.status('mykplan signed in: going to the ADP Workforce start page (the session is shared, no form expected)…');
      location.href = WORKFORCE_URL;
      return;
    }
    if (step === shown) return;
    // after a stop for the owner the page keeps saying so, also once that round is over
    if (step === 'idle' && shown === 'owner') return;
    shown = step;
    if (step === 'wait') badge.status('~ADP Workforce asks to sign in: waiting for mykplan to sign in (the saved login is typed there), then this tab goes on to Workforce');
    if (step === 'idle') badge.status(IDLE);
    if (step === 'owner') {
      badge.status(`~sign in to ADP Workforce yourself: the mykplan session did not carry over (the next try through mykplan in ${Math.round(SSO_GAP_MS / 60_000)} minutes at the earliest)`);
      if (round && ownerNoticeDue(round)) {
        gmSet(WORKFORCE_SSO_KEY, { ...round, told: round.wentAt });
        announceNotice('warning', WORKFORCE_SSO_OWNER, 'adp');
      }
    }
  };
  check();
  gmWatch(MYKPLAN_SIGNED_KEY, () => check());
  gmWatch(WORKFORCE_COMMAND_KEY, () => check());
  setInterval(check, 5000);
}
