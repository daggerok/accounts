/// <reference lib="esnext" />
// Tampermonkey functions are local bindings of its wrapper, NOT globalThis properties (twitter 2.2.4 lesson):
// check them with typeof inside try/catch
import { migrateValues } from '../shared/rename';

declare const GM_getValue: ((key: string, def?: unknown) => unknown) | undefined;
declare const GM_setValue: ((key: string, value: unknown) => void) | undefined;
declare const GM_deleteValue: ((key: string) => void) | undefined;
declare const GM_notification: ((details: { title: string; text: string; timeout?: number }) => void) | undefined;
declare const GM_openInTab: ((url: string, options?: { active?: boolean; insert?: boolean; setParent?: boolean }) => unknown) | undefined;
declare const GM_addValueChangeListener: ((key: string, fn: (name: string, oldValue: unknown, newValue: unknown, remote: boolean) => void) => number) | undefined;

// the script's own copy of the last read (written to the sheet from it); the viewer never gets it directly
export const DATASET_KEY = 'accounts.dataset';
// state of the last read for the viewer: { status, message, at, accounts, positions }
export const RUN_KEY = 'accounts.run';
// the transactions history (shared/transactions TxnStore): read once a day, written to the sheet from here
export const TXNS_KEY = 'accounts.transactions';
// the time of the last transactions read that changed nothing (transactions-sync.ts lastTxnsRead): a small key instead of
// writing the whole store again only for its new time
export const TXNS_CHECKED_KEY = 'accounts.transactionsCheckedAt';
// which accounts' transactions were read again from their first day for the fields added later (transactions-sync.ts
// FIELDS): { account number: FIELDS }
export const TXNS_FIELDS_KEY = 'accounts.transactionsFields';
// Fidelity's tax info of this year (shared/tax.ts TaxStore): which dividends are qualified, read once a day
export const TAX_KEY = 'accounts.tax';
// the ADP 401k history read on mykplan (shared/adp/mykplan.ts AdpStore)
export const ADP_KEY = 'accounts.adpTransactions';
// the signal after a sheet write, { at, sets } (shared/sheets/sync SheetsSignal): the viewer reads those sets back
export const SHEETS_KEY = 'accounts.sheets';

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

export function gmDelete(key: string): void {
  try { if (typeof GM_deleteValue === 'function') GM_deleteValue(key); } catch { /* not available */ }
}

// a Chrome notification, so a paused run in a background tab is not missed
// (timeout 0: it stays until closed)
export function notify(title: string, text: string, timeout = 0): void {
  try { if (typeof GM_notification === 'function') GM_notification({ title, text, timeout }); } catch { /* not available */ }
}
