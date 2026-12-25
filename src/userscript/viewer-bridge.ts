/// <reference lib="esnext" />
// The viewer page (role viewer): mark the page and hand over the status, now and on every change (shared/bridge.ts)
import { fromThisPage } from './bridge';
import { maskUser } from './badge';
import { act } from './audit';
import { viewerOpens } from './keep-alive';
import { SCOPE_401K } from '../shared/action-log';
import { COMMAND_KEY } from './command';
import { ACTION_LOG_KEY, DATASET_KEY, FEEDLESS_KEY, RUN_KEY, SHEETS_KEY, TAX_KEY, TAX_YEARS_ASKED_KEY, TXNS_CHECKED_KEY, TXNS_FIELDS_KEY, TXNS_KEY, TXNS_PARSER_KEY, CLOSES_CHECKED_KEY, CLOSES_KEY, REALIZED_KEY, gmDelete, gmGet, gmSet, gmWatch } from './gm';
import { postRawToViewer, postToViewer, readViewerMessage } from '../shared/bridge';
import { WATCH_KEY } from './watch';
import { READS_KEY } from './here';
import { SENT_KEY, TRIP_KEY } from './trip';
import { NOTICE_KEY, NOTICE_LOG_KEY, NOTIFY_KEY } from '../shared/notice';
import { GOOGLE_KEY, REJECTED_KEY, handoffSheet, rejectedNow, takesHandoff } from './sheets-gm';
import { PIN_KEY, idTail } from './pin';
import { focusBackDue, type Login } from './signin';
import { VERSION, LOGIN_KEY, AUTO_KEY, PRINTS_KEY, RESUME_KEY, REFUSED_KEY, ADP_LOGIN_KEY, ADP_AUTO_KEY, ADP_REFUSED_KEY, ADP_COMMAND_KEY, ADP_OPENED_KEY, PANEL_KEY, LANG_KEY, ADP_TAB_KEY, FIDELITY_OPENED_KEY, VIEWER_SEEN_KEY, FOCUS_BACK_KEY, WORKFORCE_COMMAND_KEY, ADP_LIFE_KEY, WORKFORCE_LIFE_KEY, MYKPLAN_SIGNED_KEY, WORKFORCE_SSO_KEY, ADP_DOWN_KEY, ADP_DOWN_NOTICED_KEY, KEYS, tabSeen, openFidelityTab, openAdpTab, watchPauses, CONTRACT_KEY, pinFor, loginHooks } from './common';


// Viewer page (GitHub Pages or the dev server): mark the page and hand over the data, now and on every change
export function onViewer(): void {
  document.documentElement.dataset.accountsUserscript = VERSION;
  // the viewer tab seen last takes the focus back after a sign-in that came to the front by itself (onLogin, loginWorked)
  const me = Math.random().toString(36).slice(2);
  // the viewer opens the mykplan tab again: it knows when the Mac slept, so a tab that slept too is not taken for closed
  void watchPauses();
  const seen = () => { if (!document.hidden) gmSet(VIEWER_SEEN_KEY, { id: me, at: Date.now() }); };
  seen();
  document.addEventListener('visibilitychange', seen);
  window.addEventListener('focus', seen);
  // a viewer that closes drops its mark, so another open viewer takes over the timer below
  window.addEventListener('pagehide', () => { if (gmGet<{ id?: string } | null>(VIEWER_SEEN_KEY, null)?.id === me) gmDelete(VIEWER_SEEN_KEY); });
  // 👀 on keeps a mykplan tab open (owner 2026-12-07: "you must always do refreshes and keep it open active"): a tab
  // closed meanwhile opens again in the background once no ADP tab beat for ADP_TAB_FRESH_MS and none was opened in the
  // last ADP_OPEN_GAP_MS (openAdpTab, adp-sync.ts shouldOpenTab); until then only the viewer's 👀 or reload opened it
  setInterval(async () => {
    if (gmGet<boolean>(WATCH_KEY, false) !== true || !viewerOpens(gmGet<unknown>(VIEWER_SEEN_KEY, null), me)) return;
    const seenAt = tabSeen(ADP_TAB_KEY);
    if (!(await openAdpTab())) return;
    const ago = seenAt ? `the last mykplan tab beat ${Math.round((Date.now() - seenAt) / 60_000)} min ago` : 'no mykplan tab was open';
    act('viewer', SCOPE_401K, 'mykplan tab opened again', 'ok', `${ago}: opened in the background (👀 on)`);
  }, 60_000);
  gmWatch(FOCUS_BACK_KEY, (raw) => {
    const last = gmGet<{ id: string } | null>(VIEWER_SEEN_KEY, null);
    if (focusBackDue(raw as { at: number } | null, Date.now()) && last?.id === me) { try { window.focus(); } catch { /* no grant */ } }
  });
  // every message type and its shape: shared/bridge.ts
  // `chosen`: the owner switched 👀 on or off at least once (here, on the Fidelity badge or in the viewer); the viewer
  // then never switches it on by itself (owner 2026-11-24: "do not want if it was disabled previously")
  const postWatch = () => postToViewer('accounts:watch', { on: gmGet<boolean>(WATCH_KEY, false) === true, chosen: gmGet<boolean | null>(WATCH_KEY, null) !== null });
  // 🔔 on or off (shared/notice.ts), and each new notice of the Fidelity tab for the popup
  const postNotify = () => postToViewer('accounts:notify', { on: gmGet<boolean>(NOTIFY_KEY, false) === true });
  // each saved login as the viewer may know it: saved or not, the user name masked, auto login on or off, refused or not
  const postLogins = () => postToViewer('accounts:logins', Object.fromEntries((['fidelity', 'adp'] as const).map((s) => {
    const h = loginHooks(s);
    const u = h.saved();
    return [s, { saved: !!u, user: u ? maskUser(u) : null, auto: h.auto(), refused: !!gmGet<number>(KEYS[s].refused, 0) }];
  })));
  // the last notice of each kind for the notifications map (shared/notice-log.ts): status of the jobs, no data; a log
  // dropped (Clear map, Full reset) goes over as an empty one
  const postNoticeLog = () => postRawToViewer('accounts:notice-log', gmGet<string | null>(NOTICE_LOG_KEY, null) ?? '{}');
  // the audit of the script's actions (shared/action-log.ts) for ⚙️ Settings, again at every change (in real time)
  const postActionLog = () => postRawToViewer('accounts:action-log', gmGet<string | null>(ACTION_LOG_KEY, null) ?? '{}');
  // a handed-over spreadsheet that waits for Allow (or was declined) on the Fidelity panel (pin.ts): status only, the tail
  // of the id, so the viewer can say where to confirm. A sheet the Fidelity tab will pin by itself (adopt) does not wait
  const postPin = () => {
    const id = handoffSheet(gmGet<string | null>(GOOGLE_KEY, null));
    const step = pinFor(id);
    postToViewer('accounts:sheet-pin', step === 'ask' || step === 'declined' ? { waiting: step, tail: idTail(id) } : { waiting: null });
  };
  // the tokens Google Sheets rejected (expiry times only): the viewer renews its token at the next click or key when it is
  // one of them. At hello too, so a viewer opened later learns of it
  const postRejected = () => postToViewer('accounts:token-rejected', rejectedNow());
  window.addEventListener('message', (e) => {
    // a message the browser delivered (postMessage), never an event a page script built and dispatched itself
    if (!e.isTrusted) return;
    if (e.origin !== location.origin) return;
    // every type and its check: shared/bridge.ts
    const m = readViewerMessage(e.data);
    if (!m) return;
    // the Google token after ☁️ and each silent renew: the Fidelity tab writes the fidelity_* tabs with it, to the pinned
    // spreadsheet only (a page of this origin may post another id: it waits for Allow on Fidelity, pin.ts)
    // (a token rejected already never replaces a good one, sheets-gm.ts takesHandoff)
    if (m.type === 'accounts:google' && takesHandoff(gmGet<unknown>(GOOGLE_KEY, null), m.json, Date.now(), rejectedNow())) { gmSet(GOOGLE_KEY, m.json); postPin(); }
    if (m.type === 'accounts:command') {
      gmSet(COMMAND_KEY, JSON.stringify({ mode: 'sync', at: Date.now() }));
      gmSet(ADP_COMMAND_KEY, JSON.stringify({ mode: 'sync', at: Date.now() }));
      // an open Workforce tab reads at the same time (owner 2026-12-03: "refresh will be done for all 3 sites
      // simultaneously"); a closed one opens again only after mykplan signed in (onMykplan)
      gmSet(WORKFORCE_COMMAND_KEY, JSON.stringify({ mode: 'sync', at: Date.now() }));
      // a reload while 👀 is on and no mykplan tab is open opens one in the background: it takes the command on load
      // (owner 2026-11-30: "why we dont do a refresh for adp site on viewer refresh?")
      if (fromThisPage(e) && gmGet<boolean>(WATCH_KEY, false) === true) { void openAdpTab(); void openFidelityTab(); }
    }
    // the viewer opens a site tab at its start page (entry.ts): the same mark as the script's own openings
    if (m.type === 'accounts:opened' && fromThisPage(e)) gmSet(m.site === 'fidelity' ? FIDELITY_OPENED_KEY : ADP_OPENED_KEY, Date.now());
    if (m.type === 'accounts:watch-set') {
      gmSet(WATCH_KEY, m.on);
      // 👀 on opens both sources (owner 2026-11-30: "by clicking on eyes I want to open both tabs"): the viewer opens
      // Fidelity, the script opens mykplan in the background when no mykplan tab is open
      if (m.on && fromThisPage(e)) void openAdpTab(true);
    }
    if (m.type === 'accounts:notify-set') gmSet(NOTIFY_KEY, m.on);
    if (m.type === 'accounts:request') { postRawToViewer('accounts:run', gmGet(RUN_KEY, null)); postRawToViewer('accounts:contract', gmGet(CONTRACT_KEY, null)); }
    // Full reset in the viewer: the script forgets its copy of the data, the last read and the Google token (the
    // Fidelity login stays: 🔑 on Fidelity manages it). The spreadsheet pin (PIN_KEY) and the time of the last sync command
    // stay too: only this page itself is listened to, and a reset must not open the way to another sheet. With
    // the prints gone the next handoff cannot be adopted either: the same sheet as the pin writes on, another one asks
    if (m.type === 'accounts:forget' && fromThisPage(e)) [DATASET_KEY, RUN_KEY, GOOGLE_KEY, COMMAND_KEY, RESUME_KEY, WATCH_KEY, CONTRACT_KEY, TXNS_KEY, CLOSES_KEY, CLOSES_CHECKED_KEY, REALIZED_KEY, REJECTED_KEY, TXNS_CHECKED_KEY, TXNS_FIELDS_KEY, TXNS_PARSER_KEY, TAX_KEY, TAX_YEARS_ASKED_KEY, SHEETS_KEY, PRINTS_KEY, TRIP_KEY, SENT_KEY, NOTIFY_KEY, NOTICE_KEY, NOTICE_LOG_KEY, ACTION_LOG_KEY, ADP_LIFE_KEY, WORKFORCE_LIFE_KEY, READS_KEY, ADP_DOWN_KEY, ADP_DOWN_NOTICED_KEY, MYKPLAN_SIGNED_KEY, WORKFORCE_SSO_KEY, FEEDLESS_KEY].forEach(gmDelete);
    if (m.type === 'accounts:hello') { postToViewer('accounts:login', { saved: !!gmGet<Login | null>(LOGIN_KEY, null) }); postLogins(); postWatch(); postNotify(); postPin(); postRejected(); postNoticeLog(); postActionLog(); }
    // Clear map on the notifications map: the log alone goes, from this page only (any page of this origin can post)
    if (m.type === 'accounts:notice-log-clear' && fromThisPage(e)) gmDelete(NOTICE_LOG_KEY);
    // the logins are set up in the viewer (owner 2026-11-30: "setup everything inside our viewer and not spread different
    // settings between different sites") and kept here, in Tampermonkey storage: the viewer hands one over once and keeps
    // nothing; it gets back only "saved or not" and a masked user name. Only this page itself may hand one over: a page of
    // another app on this origin that frames the viewer posts from another window and is not listened to
    if ((m.type === 'accounts:login-set' || m.type === 'accounts:login-forget' || m.type === 'accounts:login-auto') && fromThisPage(e)) {
      const hooks = loginHooks(m.site);
      if (m.type === 'accounts:login-set' && m.user && m.pass) hooks.save(m.user, m.pass);
      if (m.type === 'accounts:login-forget') hooks.forget();
      if (m.type === 'accounts:login-auto') hooks.setAuto(m.on);
      // answer each change at once: a login saved again with the same values changes no stored value, so no watcher
      // fires, and the viewer would never see its Save confirmed
      postLogins();
    }
    if (m.type === 'accounts:panel-set') gmSet(PANEL_KEY, m.on);
    // the language of this viewer, for the panels on the sites (badge.ts)
    if (m.type === 'accounts:lang' && fromThisPage(e) && gmGet<string>(LANG_KEY, 'en') !== m.lang) gmSet(LANG_KEY, m.lang);
    // the held stocks and ETFs no published feed has: the daily price history run asks for them too, and only for what is
    // held (ranges-sync.ts rangeSymbols), so a list from another page asks for nothing more. Only this page itself
    if (m.type === 'accounts:feedless' && fromThisPage(e)) gmSet(FEEDLESS_KEY, m.symbols);
  });
  // no data crosses this bridge (one way data flow): only the signal that the sheet has new sets, the viewer reads them
  // from the sheet; the run state, the login yes or no, 👀 and the contract report are status, not data
  gmWatch(SHEETS_KEY, (v) => postRawToViewer('accounts:sheets', v));
  postRawToViewer('accounts:run', gmGet(RUN_KEY, null));
  postToViewer('accounts:login', { saved: !!gmGet<Login | null>(LOGIN_KEY, null) });
  gmWatch(RUN_KEY, (v) => postRawToViewer('accounts:run', v));
  gmWatch(LOGIN_KEY, (v) => postToViewer('accounts:login', { saved: !!v }));
  const postPanel = () => postToViewer('accounts:panel', { open: gmGet<boolean>(PANEL_KEY, false) === true });
  postPanel();
  gmWatch(PANEL_KEY, postPanel);
  postLogins();
  [LOGIN_KEY, ADP_LOGIN_KEY, AUTO_KEY, ADP_AUTO_KEY, REFUSED_KEY, ADP_REFUSED_KEY].forEach((key) => gmWatch(key, postLogins));
  postWatch();
  gmWatch(WATCH_KEY, postWatch);
  postNotify();
  gmWatch(NOTIFY_KEY, postNotify);
  gmWatch(NOTICE_KEY, (v) => postRawToViewer('accounts:notice', v));
  postNoticeLog();
  gmWatch(NOTICE_LOG_KEY, postNoticeLog);
  postActionLog();
  gmWatch(ACTION_LOG_KEY, postActionLog);
  postRawToViewer('accounts:contract', gmGet(CONTRACT_KEY, null));
  gmWatch(CONTRACT_KEY, (v) => postRawToViewer('accounts:contract', v));
  postPin();
  gmWatch(PIN_KEY, postPin);
  postRejected();
  gmWatch(REJECTED_KEY, postRejected);
  gmWatch(GOOGLE_KEY, postPin);
}
