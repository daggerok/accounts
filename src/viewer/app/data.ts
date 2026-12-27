/// <reference lib="esnext" />
// Where the dataset comes from in the viewer: only Google Sheets (one way data flow: Fidelity tab -> sheet -> viewer,
// app/google.ts reads it), kept in IndexedDB of the viewer origin for a fast next visit. The userscript bridge brings
// status only: the last run, the login yes or no, 👀, the contract report and a spreadsheet waiting for Allow
import { parseAdpStore, type AdpStore } from '../../shared/adp/mykplan';
import { parseWorkforceStore, type WorkforceStore } from '../../shared/adp/workforce';
import { mergeHistory } from '../../shared/history';
import { parseTxnStore, type TxnStore } from '../../shared/transactions';
import { parseClosesStore, type ClosesStore } from '../../shared/closes';
import { parseDividendStore, type DividendStore } from '../../shared/dividend-history';
import { parseRealizedStore, sameRealized, type RealizedStore } from '../../shared/realized';
import { parseDataset, type Dataset } from '../../shared/model';
import { createStore } from '../../shared/store';
import type { Report } from '../../shared/contract';
import { noticeFresh, noticeOf, pushNotice, type Notice } from '../../shared/notice';
import { FEEDLESS_MAX, postToScript, readScriptMessage, type RunState } from '../../shared/bridge';
import { actionLog } from './action-audit';
import type { Word } from '../../shared/notice-words';
import { FIDELITY_TAB_NAME, MYKPLAN_ROOT, SUMMARY_URL } from '../../shared/sites';
import { cacheGet, cacheSet } from './cache';
import { t, type Lang } from './i18n';
import { AWAIT_MS, awaitingNow } from './awaiting';
import { noteOwn, scriptNoticeLog } from './notice-logs';

export type Source = 'sheets' | 'cache';
interface DataState { ds: Dataset | null; source: Source | null; error: string | null }
export const dataset = createStore<DataState>({ ds: null, source: null, error: null });

// the last read in the Fidelity tab: { status, at, accounts, positions, message }
export const runState = createStore<RunState | null>(null);
// true while the viewer waits for the fresh read its reload asked the script for (app/awaiting.ts): the 👀 blinks
export const awaiting = createStore<boolean>(false);
// a Fidelity login saved in the script (only "yes or no" crosses the bridge, never the login itself)
export const loginSaved = createStore<boolean | null>(null);
// 👀 Watch on or off, only by the owner's hand (owner 2026-11-24: no pause by the clock, set and unset by me): kept in
// the script's storage, so the Fidelity tab (its badge has the same switch) and every viewer tab agree, and mirrored in
// this browser's localStorage so 👀 shows right at once after a reload. `watchChosen`: switched at least once, so the
// viewer never switches it on by itself again
const WATCH_MIRROR = 'accounts.watch';
const mirror = (): string | null => { try { return localStorage.getItem(WATCH_MIRROR); } catch { return null; } };
export const watching = createStore<boolean>(mirror() === 'on');
export const watchChosen = createStore<boolean>(mirror() !== null);
const remember = (on: boolean) => { try { localStorage.setItem(WATCH_MIRROR, on ? 'on' : 'off'); } catch { /* private window */ } };
// the script's live check of the contract with Fidelity (src/shared/contract.ts)
export const contract = createStore<Report | null>(null);
// 🔔 notifications (shared/notice.ts): off by default, kept in the script's storage like 👀, so this switch and the 🔔 of
// the Fidelity panel are one; while on, each notice of the Fidelity tab shows here as a popup
export const notifyOn = createStore<boolean>(false);
// the script's panel on Fidelity and mykplan: open or minimized (owner 2026-11-30: minimized by default, set here too)
export const panelOpen = createStore<boolean>(false);
// the script's switches mirrored here, so a settings export carries them and an import hands them back to the script
// (owner 2026-11-30: "its safe to export such stuff into files"): 🔔 and the panel; 👀 has its mirror since 2026-11-24
const NOTIFY_MIRROR = 'accounts.notify';
const PANEL_MIRROR = 'accounts.panel-open';
const mirrorSet = (key: string, on: boolean) => { try { localStorage.setItem(key, on ? 'on' : 'off'); } catch { /* private window */ } };
// the held stocks and ETFs no published feed has (app/feeds.ts feedless): handed to the script, which reads their price
// history from Fidelity once a day too (userscript/ranges-sync.ts); once a page and again on each change
let feedlessSent: string | null = null;
export function handFeedless(symbols: readonly string[] | null): void {
  if (!symbols) return;
  const list = symbols.slice(0, FEEDLESS_MAX);
  const key = list.join(',');
  if (key === feedlessSent) return;
  feedlessSent = key;
  postToScript({ type: 'accounts:feedless', symbols: list });
}
/** the script's panels on the sites speak the language of the viewer: handed over at the start and after every 🇺🇸 🇷🇺 (ui/App.tsx) */
export const handLang = (language: Lang): void => postToScript({ type: 'accounts:lang', lang: language });
export function setPanelOpen(on: boolean): void {
  postToScript({ type: 'accounts:panel-set', on });
  panelOpen.set(on);
  mirrorSet(PANEL_MIRROR, on);
}
/** after an import: the switches the file carried go to the script (the page reloads right after) */
export function pushScriptSwitches(storage: Pick<Storage, 'getItem'> = localStorage): void {
  const read = (key: string): boolean | null => { const v = storage.getItem(key); return v === 'on' ? true : v === 'off' ? false : null; };
  const w = read(WATCH_MIRROR);
  const n = read(NOTIFY_MIRROR);
  const p = read(PANEL_MIRROR);
  if (w !== null) postToScript({ type: 'accounts:watch-set', on: w });
  if (n !== null) postToScript({ type: 'accounts:notify-set', on: n });
  if (p !== null) postToScript({ type: 'accounts:panel-set', on: p });
}
// the spreadsheet this page hands over is not the one the script may write to (userscript/pin.ts): it waits for Allow
// on the Fidelity panel, or was declined there; only the tail of its id crosses the bridge
interface SheetPin { waiting: 'ask' | 'declined'; tail: string }
export const sheetPin = createStore<SheetPin | null>(null);
/** the Google tokens Sheets rejected in a site tab, as their expiry times (shared/sheets/rejected.ts); google.ts acts on them */
export const rejectedTokens = createStore<readonly number[]>([]);
export const notices = createStore<Notice[]>([]);
export function setNotify(on: boolean): void {
  postToScript({ type: 'accounts:notify-set', on });
  notifyOn.set(on);
  mirrorSet(NOTIFY_MIRROR, on);
  if (!on) notices.set([]);
}
export const closeNotice = (n: Notice): void => notices.set(notices.get().filter((x) => x !== n));

const CACHE_KEY = 'dataset';
const TXNS_CACHE_KEY = 'transactions';
const ADP_CACHE_KEY = 'adp';
const WORKFORCE_CACHE_KEY = 'workforce';
const CLOSES_CACHE_KEY = 'closes';
const REALIZED_CACHE_KEY = 'realized';
const DIVIDEND_HISTORY_CACHE_KEY = 'dividendHistory';

// the ADP Workforce pay statements and W-2 list (shared/adp/workforce.ts), from the sheet's adp_workforce_* tabs, kept
// in IndexedDB too: Settings -> Taxes and the Taxes page take the wages and the pre-tax money of the year from it
export const workforce = createStore<WorkforceStore | null>(null);
export function acceptWorkforce(input: string | WorkforceStore, fromCache = false): void {
  const store = parseWorkforceStore(input);
  if (!store) return;
  const cur = workforce.get();
  if (cur && cur.at > store.at) return;
  workforce.set(store);
  if (!fromCache) void cacheSet(WORKFORCE_CACHE_KEY, typeof input === 'string' ? input : JSON.stringify(store));
}

// the ADP 401k history (shared/adp/mykplan.ts), from the sheet's adp_mykplan_transactions, kept in IndexedDB too
export const adpHistory = createStore<AdpStore | null>(null);
export function acceptAdp(input: string | AdpStore, fromCache = false): void {
  const store = parseAdpStore(input);
  if (!store) return;
  const cur = adpHistory.get();
  if (cur && cur.at > store.at) return;
  adpHistory.set(store);
  if (!fromCache) void cacheSet(ADP_CACHE_KEY, typeof input === 'string' ? input : JSON.stringify(store));
}

// the transactions history the script reads once a day (shared/transactions), from the sheet, kept in IndexedDB too
export const transactions = createStore<TxnStore | null>(null);
// `input`: the cached JSON, or the store just built from the sheet (not turned into JSON and read back first)
export function acceptTxns(input: string | TxnStore, fromCache = false): void {
  const store = parseTxnStore(input);
  if (!store) return;
  const cur = transactions.get();
  if (cur && cur.at > store.at) return;
  transactions.set(store);
  if (!fromCache) void cacheSet(TXNS_CACHE_KEY, typeof input === 'string' ? input : JSON.stringify(store));
}

// the daily closes of every ticker of the transactions (shared/closes.ts), from the sheet's fidelity_price_closes, kept
// in IndexedDB too: the total return columns of the periods after All take the close of a period's base day from it
export const closes = createStore<ClosesStore | null>(null);
export function acceptCloses(input: string | ClosesStore, fromCache = false): void {
  const store = parseClosesStore(input);
  if (!store) return;
  const cur = closes.get();
  if (cur && cur.at > store.at) return;
  closes.set(store);
  if (!fromCache) void cacheSet(CLOSES_CACHE_KEY, typeof input === 'string' ? input : JSON.stringify(store));
}

// the positions closed in a tax year with their lots (shared/realized.ts), from the sheet's fidelity_closed_positions and
// fidelity_closed_lots, kept in IndexedDB too like the daily closes: the Realized gains card of the Taxes page
export const realized = createStore<RealizedStore | null>(null);
export function acceptRealized(input: string | RealizedStore, fromCache = false): void {
  const json = typeof input === 'string' ? input : JSON.stringify(input);
  const store = parseRealizedStore(json);
  if (!store) return;
  const cur = realized.get();
  if (cur && cur.at > store.at) return;
  realized.set(store);
  if (!fromCache && !sameRealized(cur, store)) void cacheSet(REALIZED_CACHE_KEY, json);
}

// the dividend history of the tickers (shared/dividend-history.ts), from the sheet's fidelity_dividend_history, kept in
// IndexedDB too: the type of each payment of the Dividend calendar
export const dividendHistory = createStore<DividendStore | null>(null);
export function acceptDividendHistory(input: string | DividendStore, fromCache = false): void {
  const store = parseDividendStore(input);
  if (!store) return;
  const cur = dividendHistory.get();
  if (cur && cur.at > store.at) return;
  dividendHistory.set(store);
  if (!fromCache) void cacheSet(DIVIDEND_HISTORY_CACHE_KEY, JSON.stringify(store));
}

/**
 * a new copy replaces the shown one unless it is older. `input`: JSON (the cache), checked here; or a dataset already
 * checked by parseDataset (the sheet: datasetFromTabs), taken as it is, so a load no longer writes it to JSON and reads it
 * back before the one JSON the cache needs
 */
export function accept(input: string | Dataset, source: Source): boolean {
  const ds = typeof input === 'string' ? parseDataset(input) : input;
  if (!ds) { dataset.set((s) => ({ ...s, error: t('could not read the data (another version?)') })); return false; }
  const cur = dataset.get();
  if (cur.ds && cur.ds.builtAt > ds.builtAt) return false;
  // the daily history only grows: a copy that lacks it (the sheet, an older script) keeps the one already shown
  // (owner 2026-11-24: the balance chart vanished when the sheet copy of the same time replaced the script's)
  const next = cur.ds?.history ? { ...ds, history: mergeHistory(cur.ds.history, ds.history), historyAt: [cur.ds.historyAt, ds.historyAt].filter(Boolean).sort().pop() } : ds;
  dataset.set({ ds: next, source, error: null });
  // a copy restored from the cache is already there: no write back, unless the history merge changed it
  if (source !== 'cache' || next !== ds) void cacheSet(CACHE_KEY, next === ds && typeof input === 'string' ? input : JSON.stringify(next));
  return true;
}

/** ask an open Fidelity tab to read the positions now (a read; the command is used once and only for 2 minutes) */
export const requestSync = (): void => { postToScript({ type: 'accounts:command', mode: 'sync' }); };

// settles once the cached copies are restored, read or not (cacheGet answers null on any failure): app/google.ts waits
// for it before choosing between the changed sets and a full read, else a reload with a saved Google sign-in saw no data
// yet and read every set, the whole transactions tab included. Resolved at once where startData never runs (tests)
const RESTORE_WAIT_MS = 3000;
let restored: Promise<void> = Promise.resolve();
export const cacheRestored = (): Promise<void> => restored;

/** another spreadsheet: the shown copy belongs to the old one, so it goes from the screen and from IndexedDB */
export function clearData(): void {
  dataset.set({ ds: null, source: null, error: null });
  transactions.set(null);
  adpHistory.set(null);
  workforce.set(null);
  closes.set(null);
  realized.set(null);
  dividendHistory.set(null);
  void cacheSet(DIVIDEND_HISTORY_CACHE_KEY, null);
  void cacheSet(WORKFORCE_CACHE_KEY, null);
  void cacheSet(CLOSES_CACHE_KEY, null);
  void cacheSet(REALIZED_CACHE_KEY, null);
  void cacheSet(CACHE_KEY, null);
  void cacheSet(TXNS_CACHE_KEY, null);
  void cacheSet(ADP_CACHE_KEY, null);
}

export function startData(): void {
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin) return;
    // every type and its check: shared/bridge.ts
    const m = readScriptMessage(e.data);
    if (!m) return;
    switch (m.type) {
      case 'accounts:run': runState.set(m.payload); break;
      case 'accounts:contract': contract.set(m.payload); break;
      case 'accounts:watch':
        watching.set(m.payload.on);
        if (m.payload.chosen) { watchChosen.set(true); remember(m.payload.on); }
        break;
      case 'accounts:notify': notifyOn.set(m.payload.on); mirrorSet(NOTIFY_MIRROR, m.payload.on); break;
      case 'accounts:panel': panelOpen.set(m.payload.open); mirrorSet(PANEL_MIRROR, m.payload.open); break;
      case 'accounts:token-rejected': rejectedTokens.set(m.payload); break;
      case 'accounts:sheet-pin': sheetPin.set(m.payload.waiting === null ? null : m.payload); break;
      // the viewer is the only place the site tabs' notices show (no browser notification, shared/notice.ts): they come
      // here only while 🔔 is on (the script sends none otherwise), and notifyOn mirrors that same switch
      case 'accounts:notice':
        if (noticeFresh(m.payload, Date.now()) && notifyOn.get()) notices.set(pushNotice(notices.get(), m.payload));
        break;
      // the script's log of the last notice of each kind, for the notifications map (shared/notice-log.ts)
      case 'accounts:notice-log': scriptNoticeLog.set(m.payload); break;
      // the audit of the script's actions for ⚙️ Settings (app/action-audit.ts), at every change
      case 'accounts:action-log': actionLog.set(m.payload); break;
      case 'accounts:login': loginSaved.set(m.payload.saved); break;
      default: break; // logins (app/logins.ts) and the sheets signal (app/google.ts) have their own listeners
    }
  });
  // a copy that cannot be shown must not hold the others back
  const show = (json: string | null | undefined, empty: boolean, take: (json: string) => unknown): void => { if (json && empty) try { take(json); } catch { /* no cache */ } };
  // the copies that decide which parts and tabs there are, read first and shown together: one by one they drew the page in
  // steps (the 401k alone, then the accounts, then Taxes), so an address of Taxes showed Summary first and the navbar grew
  // under the reader. The transactions, the closes and the dividend history decide none of that and are the big ones, so the
  // first draw does not wait for them
  const restore = Promise.all([
    Promise.all([CACHE_KEY, ADP_CACHE_KEY, WORKFORCE_CACHE_KEY, REALIZED_CACHE_KEY].map(cacheGet)).then(([data, adp, wf, closed]) => {
      show(data, !dataset.get().ds, (json) => accept(json, 'cache'));
      show(adp, !adpHistory.get(), (json) => acceptAdp(json, true));
      show(wf, !workforce.get(), (json) => acceptWorkforce(json, true));
      show(closed, !realized.get(), (json) => acceptRealized(json, true));
    }),
    cacheGet(TXNS_CACHE_KEY).then((json) => show(json, !transactions.get(), (x) => acceptTxns(x, true))),
    cacheGet(CLOSES_CACHE_KEY).then((json) => show(json, !closes.get(), (x) => acceptCloses(x, true))),
    cacheGet(DIVIDEND_HISTORY_CACHE_KEY).then((json) => show(json, !dividendHistory.get(), (x) => acceptDividendHistory(x, true))),
  ]).then(() => undefined, () => undefined);
  // an IndexedDB that never answers must not hold the Google connection: after RESTORE_WAIT_MS it goes on without the cache
  restored = Promise.race([restore, new Promise<void>((resolve) => { setTimeout(resolve, RESTORE_WAIT_MS); })]);
  postToScript({ type: 'accounts:request' });
  postToScript({ type: 'accounts:hello' });
  // a reload of the viewer asks for fresh positions (owner 2026-11-24: "cmd+r doest helped"): when the script is there,
  // an open Fidelity tab presses its own Refresh Positions (a read) and the new copy follows in a few seconds. No age
  // rule: the read time says nothing about Fidelity's numbers, and Fidelity's "As of" label keeps the page load time
  // after Refresh Positions (seen live 2026-11-24), so neither can tell a stale copy
  setTimeout(() => { if (document.documentElement.dataset.accountsUserscript) { requestSync(); waitForRead(Date.now()); } }, 1500);
}

// from the reload's sync until a dataset read after it is shown, or AWAIT_MS
function waitForRead(since: number): void {
  const check = (): void => { awaiting.set(awaitingNow(since, dataset.get().ds?.builtAt, Date.now())); };
  check();
  if (!awaiting.get()) return;
  const stop = dataset.subscribe(() => { check(); if (!awaiting.get()) stop(); });
  setTimeout(() => { check(); stop(); }, AWAIT_MS);
}


// the start page of each site first: it sends to the sign-in when needed, the script goes on after it (userscript/entry.ts)
const opened = (site: 'fidelity' | 'adp'): void => { postToScript({ type: 'accounts:opened', site }); };
export const openFidelity = (): void => { opened('fidelity'); window.open(SUMMARY_URL, FIDELITY_TAB_NAME); };
// the 401k in its own named tab (reused), where the script reads the history
export const openMykplan = (): void => { opened('adp'); window.open(MYKPLAN_ROOT, 'accounts-adp'); };

function applyWatch(on: boolean): void {
  postToScript({ type: 'accounts:watch-set', on });
  watching.set(on);
  watchChosen.set(true);
  remember(on);
}

/** 👀 on: Fidelity opens on Positions (one named tab, reused) and keeps refreshing; off: the tab stops refreshing */
export function setWatch(on: boolean): void {
  applyWatch(on);
  if (on) openFidelity();
}

/** the words of the popup of a blocked Fidelity window, said in the app's language when shown (i18n/ru.ts has the line) */
export const BLOCKED_WINDOW: Word[] = [{ key: 'The browser blocked the Fidelity window: press 👀 to start watching' }];

/**
 * 👀 switched on by the page itself, with no click (App's first data): the browser may block that window, and then 👀
 * would look on and chosen with no Fidelity tab reading. So the window comes first; when it did not open nothing is
 * posted or remembered and a popup asks for the click (no `noopener` here: with it window.open always returns null)
 */
export function autoWatch(): boolean {
  opened('fidelity');
  if (!window.open(SUMMARY_URL, FIDELITY_TAB_NAME)) {
    const n = noticeOf('warning', BLOCKED_WINDOW, Date.now());
    noteOwn(n);
    notices.set(pushNotice(notices.get(), n));
    return false;
  }
  applyWatch(true);
  return true;
}
