/// <reference lib="esnext" />
// One Google connection for the viewer (code from mykplan-adp src/app/google.ts, pattern google-sheets-in-browser).
// One way data flow (shared/sheets/sync.ts): the viewer never writes the data tabs, it hands its token to the userscript
// (the Fidelity tab is the only writer) and reads the sheet: every data set after ☁️ Connect, then the sets that
// fidelity_updates marks newer. The sheet is watched with a small read of fidelity_updates every 10 minutes while the page
// is visible (Google sends no change events to a browser) and at once when the script signals a write
import { NO_SHEETS_ACCESS, SheetsClient, lacksSheetsAccess } from '../../shared/sheets/client';
import { GoogleAuth, accountEmail, authFailed, hintOf, loadConfig, parseSpreadsheetId, saveConfig, type GsConfig } from '../../shared/sheets/gis';
import { rejectedStep, renewNeeded, tellingGetter } from '../../shared/sheets/rejected';
import { DATA_SETS, changedSets, closesFromRows, datasetFromTabs, dividendsFromRows, readMarks, readSets, txnStoreFromTabs, type DataSet, type Marks } from '../../shared/sheets/sync';
import { createStore } from '../../shared/store';
import { postToScript, readScriptMessage } from '../../shared/bridge';
import { realizedFromRows } from '../../shared/realized';
import { accept, acceptAdp, acceptCloses, acceptDividendHistory, acceptRealized, acceptTxns, acceptWorkforce, cacheRestored, clearData, dataset, rejectedTokens, requestSync } from './data';
import { adpStoreFromRows } from '../../shared/adp/mykplan';
import { workforceFromRows } from '../../shared/adp/workforce';
import { t } from './i18n';
import { autoSectorPe } from './sector-pe-sync';
import { announceSectorPe } from './sector-pe-notice';
import { autoScreens } from './screens-sync';
import { announceScreens } from './screens-notice';
import { adoptStoredScreens, adoptedScreens, prefs, setPrefs } from './prefs';
import { ownPatch } from './screens';

export const auth = new GoogleAuth({ config: loadConfig });

/**
 * The saved Google setup (Client ID, spreadsheet, email) as a store, so a screen that shows it draws again when it
 * changes instead of reading localStorage on every draw (review RE7). Written only through `setConfig`; the reset and the
 * import of settings reload the page, which reads it again
 */
export const config = createStore<GsConfig>(loadConfig());
/** saves a change of the setup and tells every screen that shows it; false when storage is unavailable */
export function setConfig(p: Partial<GsConfig>): boolean {
  const ok = saveConfig(p);
  config.set(loadConfig());
  return ok;
}

// The Google sign-in is kept per tab until the token expires (owner 2026-11-23: "google sso should be kept until its
// expired then we will have to reconnect"): the access token (about 1 hour, scope spreadsheets) and its expiry live in
// sessionStorage of this tab, so a reload reconnects with no Google window. Since 2026-12-08 (architect review SEC3
// option a, owner: "do the best of the best"; an own origin comes later) never in localStorage: every app on
// daggerok.github.io shares that one, so a sibling app in another tab could read the token. A new tab asks Google again
// (silently when Google allows it, else at the first click). Disconnect and Full reset remove it. A deviation from the
// google-sheets-in-browser pattern (token in memory only), on the owner's request
export const TOKEN_KEY = 'accounts-google-token';
type TokenStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const tabStorage = (): TokenStorage | null => { try { return globalThis.sessionStorage ?? null; } catch { return null; } };
function saveToken(): void {
  const tok = auth.peek();
  try { if (tok) tabStorage()?.setItem(TOKEN_KEY, JSON.stringify(tok)); } catch { /* private window: memory only */ }
}
function savedToken(): { value: string; expiresAt: number } | null {
  try {
    const t = JSON.parse(tabStorage()?.getItem(TOKEN_KEY) ?? 'null') as { value?: string; expiresAt?: number } | null;
    return t && typeof t.value === 'string' && typeof t.expiresAt === 'number' ? { value: t.value, expiresAt: t.expiresAt } : null;
  } catch { return null; }
}
const dropToken = (): void => { try { tabStorage()?.removeItem(TOKEN_KEY); } catch { /* blocked storage */ } };
/**
 * The token an earlier version kept in the shared localStorage: removed on load, only this one key (never a clear() of
 * the origin every app shares). True when there was one to remove
 */
export function forgetSharedToken(storage: TokenStorage | undefined = globalThis.localStorage): boolean {
  try {
    if (!storage || storage.getItem(TOKEN_KEY) === null) return false;
    storage.removeItem(TOKEN_KEY);
    return true;
  } catch { return false; }
}

// `checked`: when the script last looked at each set (fidelity_updates checked_at or updated_at, review FT3), from the last check
// `error`: a finished English message, said in the language where it is drawn (shared/messages)
interface SheetsState { connected: boolean; busy: boolean; log: string[]; lastWritten: string | null; error: string | null; checked: Partial<Record<DataSet, string>> }
export const sheets = createStore<SheetsState>({ connected: false, busy: false, log: [], lastWritten: null, error: null, checked: {} });
// the check times of the sets into the store, only when they changed (the As of line reads them)
const keepChecked = (m: Marks): void => sheets.set((s) => (JSON.stringify(s.checked) === JSON.stringify(m.checked) ? s : { ...s, checked: m.checked }));

const add = (line: string) => sheets.set((s) => ({ ...s, log: [...s.log.slice(-50), `${new Date().toLocaleTimeString()} ${line}`] }));
// a token this page renewed for its own call (after a 401) goes to the script and into this tab's copy too
const tokens = tellingGetter(auth, () => handOff());
const client = () => new SheetsClient({ fetch: window.fetch.bind(window), getToken: tokens, spreadsheetId: loadConfig().spreadsheetId });

// the token for the userscript, handed over after every renewal
export function handOff(): void {
  saveToken();
  const tok = auth.peek();
  const spreadsheetId = loadConfig().spreadsheetId;
  if (!tok || !spreadsheetId) return;
  postToScript({ type: 'accounts:google', json: JSON.stringify({ token: tok.value, expiresAt: tok.expiresAt, spreadsheetId }) });
}
// The token is renewed only when it is about to run out and only at the owner's next click or key on the page (owner
// 2026-12-02: "ask for google auth only when its really needed? and not so often?"): a renewal opens Google's window,
// which a browser blocks without a gesture, so a renewal on a timer failed in the background and brought ☁️ back each
// hour. With the email as login_hint the window closes by itself. A renewal that fails means the sign-in is gone: ☁️
// comes back in the navbar, so the "press ☁️" of the banner has a button to press.
// A token the script saw rejected by Sheets before its time is renewed the same way, at the next click or key
let renewTimer: ReturnType<typeof setInterval> | null = null;
let armed = false;
// when this page last renewed a rejected token: a new one rejected right after it brings ☁️, not a window at every click
let rejectedRenewAt = 0;
function renewOnNextGesture(doc: Document = document): void {
  if (armed) return;
  armed = true;
  const go = (): void => {
    doc.removeEventListener('pointerdown', go, true);
    doc.removeEventListener('keydown', go, true);
    armed = false;
    const now = Date.now();
    // renewed meanwhile (after a 401 of this page itself): no second window
    if (!sheets.get().connected || !renewNeeded(auth.peek(), rejectedTokens.get(), now)) return;
    const rejected = rejectedStep(auth.peek(), rejectedTokens.get(), 0, now) === 'renew';
    void auth.get(true).then(() => { if (rejected) rejectedRenewAt = Date.now(); handOff(); }, (err: unknown) => {
      if (withoutSheets(err)) return;
      sheets.set((st) => ({ ...st, connected: false, error: `could not renew the Google token: ${err instanceof Error ? err.message : String(err)}; press ☁️` }));
    });
  };
  doc.addEventListener('pointerdown', go, true);
  doc.addEventListener('keydown', go, true);
}
/** the script's marks of rejected tokens (shared/sheets/rejected.ts): on every new mark and on every connect */
function tendRejected(): void {
  if (!sheets.get().connected) return;
  const step = rejectedStep(auth.peek(), rejectedTokens.get(), rejectedRenewAt, Date.now());
  if (step === 'renew') renewOnNextGesture();
  if (step === 'handOver') handOff();
  if (step === 'signIn') sheets.set((s) => ({ ...s, connected: false, error: 'Google does not accept the sign-in right after a renewal; press ☁️' }));
}
function keepFresh(): void {
  if (renewTimer) return;
  rejectedTokens.subscribe(tendRejected);
  renewTimer = setInterval(() => {
    if (sheets.get().connected && renewNeeded(auth.peek(), rejectedTokens.get(), Date.now())) renewOnNextGesture();
  }, 60 * 1000);
}

const giveNoToken = (): void => postToScript({ type: 'accounts:google', json: JSON.stringify({ token: '', expiresAt: 0, spreadsheetId: '' }) });
/**
 * A sign-in without the Google Sheets scope: its token is of no use to this page or to the script, so both forget it, ☁️
 * comes back and the next sign-in shows Google's consent again (no saved email: after a reload too). False for any other failure
 */
function withoutSheets(err: unknown): boolean {
  if (!lacksSheetsAccess(err)) return false;
  auth.forgetUnscoped();
  dropToken();
  giveNoToken();
  setConfig({ email: '' });
  sheets.set((s) => ({ ...s, busy: false, connected: false, error: NO_SHEETS_ACCESS }));
  return true;
}

export async function connectGoogle(): Promise<void> {
  try {
    await auth.connect();
    // the "consented once" mark until the account's email is read (connected): the next connects ask Google silently
    if (!loadConfig().email) setConfig({ email: 'consented' });
    await connected(t('connected to Google'));
  } catch (err) {
    if (withoutSheets(err)) return;
    sheets.set((s) => ({ ...s, connected: false, error: err instanceof Error ? err.message : String(err) }));
  }
}

// the account's email, read once with a token that has the email scope (an older one answers 401 and nothing changes):
// the login_hint of every silent renewal from then on
async function rememberEmail(): Promise<void> {
  const tok = auth.peek();
  if (!tok || hintOf(loadConfig().email)) return;
  const email = await accountEmail(window.fetch.bind(window), tok.value);
  // not for a token given up meanwhile (withoutSheets, Disconnect)
  if (email && auth.peek()?.value === tok.value) setConfig({ email });
}

async function connected(line: string): Promise<void> {
  try {
    // the cached copy first (main.tsx starts both at once): with a saved sign-in this runs before IndexedDB answers, saw
    // no data and read every set on each reload; waiting before `connected: true` also keeps App's auto 👀 from seeing
    // "connected, no data" in between
    await cacheRestored();
    sheets.set((s) => ({ ...s, connected: true, error: null }));
    add(line);
    void rememberEmail();
    handOff();
    keepFresh();
    tendRejected();
    watchSheet();
    // connected = the data comes by itself (owner 2026-11-23: "without any other clicks"): the sets changed since the
    // cached copy, or every set when nothing is shown yet
    if (dataset.get().ds && Object.keys(seen).length) await checkSheet();
    else await loadFromSheets();
    mirrorSectorPe();
    mirrorScreens();
  } catch (err) {
    sheets.set((s) => ({ ...s, connected: false, error: err instanceof Error ? err.message : String(err) }));
  }
}

/** Disconnect forgets the saved email too: the next connect shows Google's consent, after a reload as well */
export function disconnectGoogle(): void {
  auth.disconnect();
  dropToken();
  giveNoToken();
  setConfig({ email: '' });
  sheets.set((s) => ({ ...s, connected: false }));
  add(t('disconnected'));
}

// a failed Sheets read: a lost sign-in turns ☁️ back on; anything else (offline) only shows, the next good check clears it
function readFailed(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (withoutSheets(err)) return msg;
  if (authFailed(err)) sheets.set((s) => ({ ...s, busy: false, connected: false, error: `Google sign-in needed: ${msg}; press ☁️` }));
  else sheets.set((s) => ({ ...s, busy: false, error: `could not read the sheet: ${msg}` }));
  return msg;
}

/**
 * Another spreadsheet confirmed in Get started (the field left or Enter): the shown data and the read marks belong to
 * the old one, so both go, every set is read from the new one and the userscript gets the new id once. The same id
 * again does nothing; an empty or unusable value clears the id (as typing it did before)
 */
export function switchSpreadsheet(value: string): boolean {
  const id = parseSpreadsheetId(value);
  if (id === loadConfig().spreadsheetId) return false;
  setConfig({ spreadsheetId: id });
  generation += 1;
  seen = {};
  saveSeen();
  handOff();
  // a read of the old sheet still running ends dropped and no longer clears `busy`: this line does, the new read sets it
  sheets.set((s) => ({ ...s, busy: false, checked: {} }));
  if (id) { clearData(); void loadFromSheets(); }
  return true;
}

/** Get started: a new spreadsheet in the owner's Drive, its id saved at once */
export async function createSpreadsheet(): Promise<string | null> {
  if (!sheets.get().connected) await connectGoogle();
  if (!sheets.get().connected) return null;
  sheets.set((s) => ({ ...s, busy: true, error: null }));
  try {
    const c = new SheetsClient({ fetch: window.fetch.bind(window), getToken: tokens, spreadsheetId: '' });
    const { id } = await c.createSpreadsheet('accounts');
    setConfig({ spreadsheetId: id });
    sheets.set((s) => ({ ...s, busy: false }));
    add(t('created a spreadsheet'));
    handOff();
    // the new sheet fills from the Fidelity tab: ask it for a read now
    requestSync();
    return id;
  } catch (err) {
    if (withoutSheets(err)) return null;
    sheets.set((s) => ({ ...s, busy: false, error: err instanceof Error ? err.message : String(err) }));
    return null;
  }
}

// connect by itself on load when a client id and a spreadsheet are saved; a blocked Google window waits for the first
// click or key; a declined one is not asked again in this browser session (mykplan-adp autoConnectGoogle)
const DECLINED_KEY = 'accounts-google-declined';
const declined = (): boolean => { try { return sessionStorage.getItem(DECLINED_KEY) === '1'; } catch { return false; } };
const markDeclined = (): void => { try { sessionStorage.setItem(DECLINED_KEY, '1'); } catch { /* blocked storage */ } };

export function autoConnectGoogle(doc: Document = document): void {
  forgetSharedToken();
  const cfg = loadConfig();
  if (!cfg.clientId || !cfg.spreadsheetId || sheets.get().connected) return;
  // a saved token that has not expired: connected at once, no Google window
  const saved = savedToken();
  if (saved && auth.restore(saved)) { void connected(t('connected to Google (saved sign-in)')); return; }
  dropToken();
  if (declined()) return;
  const onGesture = () => {
    doc.removeEventListener('pointerdown', onGesture, true);
    doc.removeEventListener('keydown', onGesture, true);
    if (sheets.get().connected || declined()) return;
    void connectGoogle().then(() => { if (!sheets.get().connected) markDeclined(); });
  };
  void connectGoogle().then(() => {
    if (sheets.get().connected) return;
    // the missing Sheets box stays told: the window that opens at the next click is the one to tick it in
    sheets.set((s) => (s.error === NO_SHEETS_ACCESS ? s : { ...s, error: null }));
    doc.addEventListener('pointerdown', onGesture, true);
    doc.addEventListener('keydown', onGesture, true);
  });
}


// the time of each set in fidelity_updates when it was last read here, kept with the cached data so a reload reads
// only what changed meanwhile; `again`: a check came while a read ran
const SEEN_KEY = 'accounts-sheet-seen';
const loadSeen = (): Partial<Record<DataSet, string>> => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Partial<Record<DataSet, string>>; } catch { return {}; } };
const saveSeen = (): void => { try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* private window */ } };
let seen: Partial<Record<DataSet, string>> = typeof localStorage === 'undefined' ? {} : loadSeen();
let again = false;
// bumped on a switch of the spreadsheet: a read of the old one that ends later is dropped
let generation = 0;

/** ↻ read data sets from the sheet into the viewer (all of them by default) */
export async function loadFromSheets(sets: readonly DataSet[] = DATA_SETS): Promise<void> {
  if (!loadConfig().spreadsheetId || !sheets.get().connected || !sets.length) return;
  sheets.set((s) => ({ ...s, busy: true, error: null }));
  const gen = generation;
  try {
    const c = client();
    // the marks first: a write that lands during this read is picked up by the next check
    const read = await readMarks(c).catch((): Marks => ({ at: {}, checked: {} }));
    const marks = read.at;
    const tabs = await readSets(c, sets);
    if (gen !== generation) return;
    const ds = datasetFromTabs(dataset.get().ds, tabs);
    // datasetFromTabs already checked the copy (parseDataset): handed over as it is, made JSON once for the cache only
    if (ds) accept(ds, 'sheets');
    if (tabs.txns && tabs.synced) { const store = txnStoreFromTabs(tabs.txns, tabs.synced); if (store) acceptTxns(store); }
    if (tabs.workforcePay) { const wf = workforceFromRows(tabs.workforcePay, tabs.workforceW2 ?? [], marks.workforce ?? new Date().toISOString(), tabs.workforceStatements ?? [], tabs.workforceDeductions ?? []); if (wf) acceptWorkforce(wf); }
    if (tabs.closes?.length) acceptCloses({ version: 1, at: marks.closes ?? new Date().toISOString(), symbols: closesFromRows(tabs.closes), asked: {} });
    if (tabs.realizedPositions?.length) acceptRealized(realizedFromRows(tabs.realizedPositions, tabs.realizedLots ?? [], marks.realized ?? new Date().toISOString()));
    if (tabs.payouts?.length) acceptDividendHistory({ version: 1, at: marks.payouts ?? new Date().toISOString(), symbols: dividendsFromRows(tabs.payouts), read: {}, tried: {} });
    if (tabs.adp) { const adp = adpStoreFromRows(tabs.adp, marks.adp ?? new Date().toISOString(), tabs.adpBalances ?? [], tabs.adpDaily ?? []); if (adp) acceptAdp(adp); }
    sets.forEach((d) => { if (marks[d]) seen[d] = marks[d]; });
    saveSeen();
    keepChecked(read);
    sheets.set((s) => ({ ...s, busy: false }));
    add(t('loaded from the sheet: {sets}', { sets: sets.join(', ') }));
  } catch (err) {
    if (gen !== generation) return;
    add(t('load failed: {error}', { error: readFailed(err) }));
  }
  if (again) { again = false; void checkSheet(); }
}

/** read fidelity_updates and load the sets newer than the ones shown */
async function checkSheet(): Promise<void> {
  if (!loadConfig().spreadsheetId || !sheets.get().connected) return;
  if (sheets.get().busy) { again = true; return; }
  let read: Marks;
  // a missing fidelity_updates (an older script) reads as empty in readTab, so whatever fails here is real: shown, and a
  // lost sign-in turns ☁️ back on
  try { read = await readMarks(client()); } catch (err) { add(t('check failed: {error}', { error: readFailed(err) })); return; }
  sheets.set((s) => (s.error ? { ...s, error: null } : s));
  keepChecked(read);
  const changed = changedSets(read.at, seen);
  if (changed.length) await loadFromSheets(changed);
}

/** the Stocks sector P/E history into its tab: on connect, on every tick and on a return to the tab (throttled inside) */
function mirrorSectorPe(): void {
  if (!loadConfig().spreadsheetId || !sheets.get().connected) return;
  void autoSectorPe(client, announceSectorPe);
}

/** the own screens of the 🔍 panel into their tab: on connect, on every change of the list and on every tick (throttled inside) */
function mirrorScreens(): void {
  if (!loadConfig().spreadsheetId || !sheets.get().connected) return;
  void autoScreens(client, {
    current: () => { adoptStoredScreens(); return prefs.get().screensOwn; },
    apply: (own, moved) => setPrefs(ownPatch(prefs.get(), own, moved)),
  }, announceScreens);
}

const CHECK_EVERY_MS = 10 * 60_000; // rare (owner 2026-11-24: "very not often" polling when no signal comes)
let watchTimer: ReturnType<typeof setInterval> | null = null;
function watchSheet(): void {
  if (watchTimer || typeof window === 'undefined') return;
  watchTimer = setInterval(() => { if (document.visibilityState === 'visible') { void checkSheet(); mirrorSectorPe(); mirrorScreens(); } }, CHECK_EVERY_MS);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { void checkSheet(); mirrorSectorPe(); mirrorScreens(); } });
  // a screen saved, renamed or deleted goes to the sheet at once (one taken from another tab: that tab writes it)
  let ownSeen = prefs.get().screensOwn;
  prefs.subscribe(() => { const now = prefs.get().screensOwn; if (now !== ownSeen) { ownSeen = now; if (now !== adoptedScreens()) mirrorScreens(); } });
  // the script's signal after a write in the Fidelity tab of this computer: check at once
  window.addEventListener('message', (e) => {
    if (e.origin === location.origin && readScriptMessage(e.data)?.type === 'accounts:sheets') {
      // a hidden tab asks for nothing: the check on its return (visibilitychange above) catches up once
      if (document.visibilityState === 'visible') void checkSheet();
    }
  });
}
