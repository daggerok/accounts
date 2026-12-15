/// <reference lib="esnext" />
// The transactions history, read with the page's session (the request the Activity page makes, a read), when
// schedule.ts says: the first time each account from its first daily value on, month by month; then from 10 days
// before the last read day, so late postings are caught (`full`), or only yesterday and today (`recent`, 👀 in the session). A window that came back too full is split until it fits.
// One account failing waits for the next day, the others keep their rows
import { addDays } from '../shared/dates';
import type { History } from '../shared/history';
import type { Account } from '../shared/model';
import { OPEN_END, SPLIT_AT, TRANSACTIONS_URL, monthWindows, parseTransactions, replaceWindow, splitWindow, txnRequest, type Txn, type TxnStore } from '../shared/transactions';
import type { Post } from './history-sync';

export const EMPTY_STORE: TxnStore = { version: 1, at: '', synced: {}, rows: [] };
const FIRST_DAY = '2024-01-01'; // an account with no daily values yet starts here
export const OVERLAP_DAYS = 10; // a full read goes this far back again
export const RECENT_DAYS = 1; // a recent read: yesterday and today
/**
 * The version of the transactions parser (shared/transactions.ts). Rows read by an older one stay as they were read
 * until the next full read; a stored copy read by an older one gets a full read at once, so an update shows its fix
 * right away (owner 2026-12-05: "updated - same": 0.1.97 dropped Fidelity's same-day copies, the doubled Dec-04 rows
 * stayed until the daily full read). 2 = same-day copies dropped
 */
export const PARSER = 2;
export const parserBehind = (stored: unknown): boolean => !(typeof stored === 'number' && stored >= PARSER);

/**
 * The same rows and the same `synced` marks: a read that brought nothing new (👀 every 10 minutes). The
 * store is then not written to Tampermonkey storage again (a few MB) only for its new `at`: that time goes under
 * TXNS_CHECKED_KEY, and `lastTxnsRead` gives the scheduler and the sheet the newer of the two, the same time as before
 */
export function sameTxns(a: TxnStore, b: TxnStore): boolean {
  // every key in the same order with the same value: the JSON of rows and marks (and so the set's print) is the same
  const same = (x: object, y: object): boolean => {
    const kx = Object.keys(x);
    const ky = Object.keys(y);
    return kx.length === ky.length && kx.every((k, i) => k === ky[i] && (x as Record<string, unknown>)[k] === (y as Record<string, unknown>)[k]);
  };
  if (!same(a.synced, b.synced) || a.rows.length !== b.rows.length) return false;
  for (let i = 0; i < a.rows.length; i++) if (a.rows[i] !== b.rows[i] && !same(a.rows[i]!, b.rows[i]!)) return false;
  return true;
}

/** the time of the last transactions read (or of the closes, portfolio.ts): the store's own `at` or the later check of a read that changed nothing */
export function lastTxnsRead(store: Pick<TxnStore, 'at'> | null, checked: unknown): string {
  const at = store?.at ?? '';
  if (typeof checked !== 'string' || Number.isNaN(Date.parse(checked))) return at;
  return !at || Number.isNaN(Date.parse(at)) || Date.parse(checked) > Date.parse(at) ? checked : at;
}

/**
 * The fields a stored row may lack because they were added later (`cusip` in 0.1.42, `price` in 0.1.40) or that changed
 * (`posted` in 0.1.85: payments dated by the day they posted, `traded` their "as of" day). An account whose rows were not
 * read since is read once more from its first day: `refill` forgets how far it was read, so startDay begins at the start
 * and the read replaces every row of it. The other accounts (another login) keep their marks
 */
export const FIELDS = 'posted';
export const needRefill = <T extends { number: string }>(accounts: readonly T[], done: unknown): T[] =>
  accounts.filter((a) => !(done && typeof done === 'object' && (done as Record<string, unknown>)[a.number] === FIELDS));
export function refill(store: TxnStore, accounts: ReadonlyArray<{ number: string }>): TxnStore {
  if (!accounts.length) return store;
  const again = new Set(accounts.map((a) => a.number));
  const synced: Record<string, string> = {};
  Object.keys(store.synced).forEach((n) => { if (!again.has(n)) synced[n] = store.synced[n]!; });
  return { ...store, synced };
}
/** the accounts read again without a failure, added to the ones done before */
export function refilled(done: unknown, accounts: ReadonlyArray<{ number: string }>, failed: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  if (done && typeof done === 'object') Object.keys(done).forEach((n) => { if ((done as Record<string, unknown>)[n] === FIELDS) out[n] = FIELDS; });
  accounts.forEach((a) => { if (failed.indexOf(a.number) < 0) out[a.number] = FIELDS; });
  return out;
}

/** the first day to read for an account */
export function startDay(account: string, store: TxnStore, history: History | undefined, overlap = OVERLAP_DAYS): string {
  const last = store.synced[account];
  if (last) return addDays(last, -overlap);
  return history?.[account]?.[0]?.date ?? FIRST_DAY;
}

/** one window, split while an answer is too full; the rows of the whole window */
async function readWindow(account: Account, w: [string, string], post: Post, depth = 0): Promise<Txn[]> {
  const rows = parseTransactions(await post(TRANSACTIONS_URL, txnRequest(account, w[0], w[1])), account.number);
  const halves = rows.length >= SPLIT_AT && depth < 8 ? splitWindow(w) : null;
  if (!halves) return rows;
  const out: Txn[] = [];
  for (const h of halves) out.push(...(await readWindow(account, h, post, depth + 1)));
  return out;
}

/** the pause before an account that failed is read once more: Fidelity's answers fail now and then and work a moment later */
const RETRY_PAUSE_MS = 3000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Read every account up to `today`; an account that fails is read once more after `retryPause`. Returns the new store,
 * the accounts that failed both times and why (owner 2026-11-30: a notice said only "Accounts failed: 1", the reason was
 * dropped)
 */
export async function readTransactions(accounts: Account[], store: TxnStore, history: History | undefined, today: string, post: Post, overlap = OVERLAP_DAYS, retryPause = RETRY_PAUSE_MS): Promise<{ store: TxnStore; failed: string[]; reasons: Record<string, string> }> {
  let rows = store.rows;
  const synced = { ...store.synced };
  const reasons: Record<string, string> = {};
  const readOne = async (a: Account): Promise<boolean> => {
    const from = startDay(a.number, store, history, overlap);
    try {
      const fresh: Txn[] = [];
      for (const w of monthWindows(from, today)) fresh.push(...(await readWindow(a, w, post)));
      // an empty answer where rows were stored, or rows whose amounts are all gone, is a broken answer, not a quiet account:
      // the stored rows and the synced day stay (the catch below)
      const had = store.rows.filter((r) => r.account === a.number && r.date >= from && r.date < today && !/PENDING/i.test(r.desc)).length;
      if (had > 0 && fresh.length === 0) throw new Error(`transactions: empty answer where ${had} rows were stored`);
      if (fresh.length >= 5 && fresh.every((r) => r.net === 0 && r.qty === 0)) throw new Error('transactions: amounts are gone');
      // everything from `from` on is replaced, the rows dated ahead of today too: a pending payment carries the day it
      // will post, and kept beside each fresh read it would be listed once more every time
      rows = replaceWindow(rows, a.number, from, OPEN_END, fresh);
      synced[a.number] = today;
      delete reasons[a.number];
      return true;
    } catch (err) {
      reasons[a.number] = (err instanceof Error ? err.message : String(err)).slice(0, 160);
      return false;
    }
  };
  const first: Account[] = [];
  for (const a of accounts) if (!(await readOne(a))) first.push(a);
  if (first.length) await sleep(retryPause);
  const failed: string[] = [];
  for (const a of first) if (!(await readOne(a))) failed.push(a.number);
  return { store: { version: 1, at: new Date().toISOString(), synced, rows }, failed, reasons };
}
