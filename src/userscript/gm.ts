/// <reference lib="esnext" />
// Tampermonkey functions are local bindings of its wrapper, NOT globalThis properties (twitter 2.2.4 lesson):
// check them with typeof inside try/catch
import { migrateValues } from '../shared/rename';

declare const GM_getValue: ((key: string, def?: unknown) => unknown) | undefined;
declare const GM_setValue: ((key: string, value: unknown) => void) | undefined;
declare const GM_deleteValue: ((key: string) => void) | undefined;
declare const GM_openInTab: ((url: string, options?: { active?: boolean; insert?: boolean; setParent?: boolean }) => unknown) | undefined;
declare const GM_getTab: ((fn: (tab: unknown) => void) => void) | undefined;
declare const GM_saveTab: ((tab: unknown) => void) | undefined;
declare const GM_getTabs: ((fn: (tabs: Record<string, unknown>) => void) => void) | undefined;
declare const GM_addValueChangeListener: ((key: string, fn: (name: string, oldValue: unknown, newValue: unknown, remote: boolean) => void) => number) | undefined;

// the script's own copy of the last read (written to the sheet from it); the viewer never gets it directly
export const DATASET_KEY = 'accounts.dataset';
// the audit of the script's actions (shared/action-log.ts), shown in ⚙️ Settings of the viewer; never in the sheet
export const ACTION_LOG_KEY = 'accounts.actionLog';
// state of the last read for the viewer: { status, message, at, accounts, positions }
export const RUN_KEY = 'accounts.run';
// when the script last told that the Positions view lacks the Sector and dividend columns (once a day, VIEW_MISSING)
export const VIEW_NOTICE_KEY = 'accounts.viewNoticeAt';
// the transactions history (shared/transactions TxnStore): read once a day, written to the sheet from here
export const TXNS_KEY = 'accounts.transactions';
// the time of the last transactions read that changed nothing (transactions-sync.ts lastTxnsRead): a small key instead of
// writing the whole store again only for its new time
export const TXNS_CHECKED_KEY = 'accounts.transactionsCheckedAt';
// which accounts' transactions were read again from their first day for the fields added later (transactions-sync.ts
// FIELDS): { account number: FIELDS }
export const TXNS_FIELDS_KEY = 'accounts.transactionsFields';
export const TXNS_PARSER_KEY = 'accounts.transactionsParser'; // the PARSER of transactions-sync.ts the stored rows were read with
// the daily closes of every ticker of the transactions (shared/closes.ts ClosesStore): read once a day, written to the sheet
// from here; the time of a run that changed nothing goes to CLOSES_CHECKED_KEY, not the whole store again
export const CLOSES_KEY = 'accounts.closes';
export const CLOSES_CHECKED_KEY = 'accounts.closesCheckedAt';
// the positions closed in a tax year and their lots (shared/realized.ts RealizedStore), written to the sheet from here
export const REALIZED_KEY = 'accounts.realized';
// the dividend history of the tickers (shared/dividend-history.ts DividendStore), written to the sheet from here
export const DIVIDEND_HISTORY_KEY = 'accounts.dividendHistory';
// Fidelity's tax info of this year (shared/tax.ts TaxStore): which dividends are qualified, read once a day
export const TAX_KEY = 'accounts.tax';
export const TAX_YEARS_ASKED_KEY = 'accounts.taxYearsAsked'; // TaxYearsAsked: past years Fidelity had no tax summary of (shared/tax-summary.ts)
// the ADP 401k history read on mykplan (shared/adp/mykplan.ts AdpStore)
export const ADP_KEY = 'accounts.adpTransactions';
// the signal after a sheet write, { at, sets } (shared/sheets/sync SheetsSignal): the viewer reads those sets back
export const SHEETS_KEY = 'accounts.sheets';
// the held stocks and ETFs no published feed has, as the viewer last handed them over (shared/bridge.ts accounts:feedless):
// the daily price history run asks Fidelity for them too (ranges-sync.ts rangeSymbols); symbols only, public data
export const FEEDLESS_KEY = 'accounts.feedless';

/**
 * The values kept under the app's earlier name move to the new keys once (shared/rename.ts), before anything reads
 * them: the data, the allowed spreadsheet, the read times. The caller leaves the saved login out (main.ts STORED_KEYS)
 */
export function gmMigrate(keys: readonly string[]): number {
  if (typeof GM_getValue !== 'function' || typeof GM_setValue !== 'function' || typeof GM_deleteValue !== 'function') return 0;
  const get = GM_getValue;
  const set = GM_setValue;
  const remove = GM_deleteValue;
  try { return migrateValues(keys, { get: (k) => get(k, undefined), set: (k, v) => set(k, v), remove: (k) => remove(k) }); } catch { return 0; }
}

export function gmGet<T>(key: string, def: T): T {
  try { return typeof GM_getValue === 'function' ? (GM_getValue(key, def) as T) : def; } catch { return def; }
}

export function gmSet(key: string, value: unknown): boolean {
  try { if (typeof GM_setValue === 'function') { GM_setValue(key, value); return true; } } catch { /* storage full or blocked */ }
  return false;
}

export function gmWatch(key: string, fn: (value: unknown) => void): void {
  try { if (typeof GM_addValueChangeListener === 'function') GM_addValueChangeListener(key, (_n, _o, v) => fn(v)); } catch { /* not available */ }
}

/** a new tab in the background, which no popup blocker stops (Tampermonkey opens it) */
export function gmOpenTab(url: string): boolean {
  try { if (typeof GM_openInTab === 'function') { GM_openInTab(url, { active: false, insert: true, setParent: true }); return true; } } catch { /* not available */ }
  return false;
}

/** this tab's own object (tab-registry.ts), {} when the manager has none; never waits more than a second */
export const gmGetTab = (): Promise<unknown> => new Promise((done) => {
  try { if (typeof GM_getTab === 'function') { const t = setTimeout(() => done({}), 1000); GM_getTab((tab) => { clearTimeout(t); done(tab ?? {}); }); return; } } catch { /* not available */ }
  done({});
});

export function gmSaveTab(tab: unknown): void {
  try { if (typeof GM_saveTab === 'function') GM_saveTab(tab); } catch { /* not available */ }
}

/** the objects of every open tab of the script ({ tab id: object }), {} when the manager has none */
export const gmGetTabs = (): Promise<Record<string, unknown>> => new Promise((done) => {
  try { if (typeof GM_getTabs === 'function') { const t = setTimeout(() => done({}), 1000); GM_getTabs((tabs) => { clearTimeout(t); done(tabs ?? {}); }); return; } } catch { /* not available */ }
  done({});
});

/** closes this tab (@grant window.close lets a userscript close a tab it did not open with window.open) */
export function closeThisTab(): void {
  try { window.close(); } catch { /* not allowed */ }
}

export function gmDelete(key: string): void {
  try { if (typeof GM_deleteValue === 'function') GM_deleteValue(key); } catch { /* not available */ }
}
