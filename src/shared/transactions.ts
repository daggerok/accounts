/// <reference lib="esnext" />
// The transactions history of Fidelity's Activity page (open items F3), the facts behind income, deposits and holdings:
// the same read-only request the page makes (POST with its appId and appName headers). Framework-free: the userscript
// reads and stores it, the viewer sums it. Answers are cut silently near 5,000 rows and the server counts the edge
// day in both windows, so windows never share a day and a big one is split
import { addDays } from './dates';

export const TRANSACTIONS_URL = '/ftgw/digital/activityapi/api/v1/transactions/history';
export const TRANSACTIONS_HEADERS = { appId: 'ap182468', appName: 'activity-orders-ui' } as const;
/** a window this full may have been cut: split it */
export const SPLIT_AT = 1500;

/** one transaction, the fields the app uses (dates in New York time, money in dollars) */
export interface Txn {
  account: string;
  // the day Fidelity lists it on: a dividend, interest or its reinvestment by the day it posted (owner 2026-12-02: the
  // Dec-02 payments "as of 2026-11-27" were missing from Dec-02), every other row by the day it was traded
  date: string;
  // the "as of" day of a posted payment when it differs from `date` (Fidelity's tradedDate): its tax info names it by it
  traded?: string;
  mnemonic: string; // DIV, RIN, BOT, SLD, TFR, JNL, ...
  cat: string; // DV = dividend or interest
  sub: string; // VP = dividend paid, RN = reinvest
  dir: string; // D = money in, W = money out
  symbol: string;
  qty: number;
  net: number;
  desc: string;
  cancelled: boolean;
  // the price of a share in a buy or a sale, Fidelity's own (amtDetail.price); not there for a payment, and not in the
  // rows read before 0.1.40
  price?: number;
  // the security's CUSIP (read since 0.1.42): Fidelity's tax info names a payment by it, not by the ticker
  cusip?: string;
  // a dividend of this year as Fidelity's Tax Info YTD lists it (shared/tax.ts): qualified or not; none when not listed
  qualified?: 'yes' | 'no';
}

export interface TxnStore { version: 1; at: string; synced: Record<string, string>; rows: Txn[] }

const NY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
/** epoch seconds -> the New York calendar day */
export const nyDate = (epochS: number): string => NY.format(new Date(epochS * 1000));
/** an ISO day at New York midnight, as epoch seconds (what the request takes) */
export const nyEpoch = (iso: string): number => {
  const g = Date.parse(`${iso}T04:00:00Z`) / 1000; // midnight EDT; in EST that moment is 23:00 of the day before, midnight is 1 h later
  return nyDate(g) === iso ? g : g + 3600;
};

/** the request body of one account and window [from, to] (both days included) */
export function txnRequest(account: { number: string; name: string }, from: string, to: string): unknown {
  const b64 = btoa(Array.from(new TextEncoder().encode(account.name)).map((c) => String.fromCharCode(c)).join(''));
  return {
    filter: {
      accounts: [{ acctNum: account.number, acctName: b64, acctType: 'Brokerage' }],
      searchCriteriaDetail: { txnFromDate: nyEpoch(from), txnToDate: nyEpoch(to), includeBasketNames: false, includeCoreFundSettlementTransactions: true, includeFullyPaidLendingTxn: false },
    },
  };
}

const num = (v: unknown): number => { const n = typeof v === 'number' ? v : Number(v); return Number.isFinite(n) ? n : 0; };
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
/** a nested field of an untyped answer */
const at = (o: unknown, ...keys: string[]): unknown => keys.reduce<unknown>((x, k) => (x && typeof x === 'object' ? (x as Record<string, unknown>)[k] : undefined), o);

const PENDING_ROW = /\bPENDING\b/i;
/** Fidelity's same-day copy of a row (brokerageDetail.additionalDetail.isIntraday), sent until the day is closed */
const isIntraday = (t: unknown): boolean => at(t, 'brokerageDetail', 'additionalDetail', 'isIntraday') === true;
/**
 * The rows of one answer; throws when the answer has no transactions list (Fidelity changed it). Until Fidelity closes
 * a day, its answer carries each posted row of that day twice: the posted row and its same-day copy, alike in every
 * field the app keeps (owner 2026-12-05: every Dec-04 row was listed twice in the viewer, once on Fidelity). Fidelity's
 * page shows one, so a same-day copy is dropped when a posted row like it is in the answer, one copy per posted row; a
 * same-day row with no posted twin yet (a pending payment) stays
 */
export function parseTransactions(json: unknown, account: string): Txn[] {
  const list = (json as { data?: { transactions?: unknown } } | null)?.data?.transactions;
  if (!Array.isArray(list)) throw new Error('transactions: no data.transactions in the answer');
  const rows = list.map((t) => parseRow(t, account));
  const posted = new Map<string, number>();
  rows.forEach((r, i) => { if (!isIntraday(list[i])) posted.set(JSON.stringify(r), (posted.get(JSON.stringify(r)) ?? 0) + 1); });
  return rows.filter((r, i) => {
    if (!isIntraday(list[i])) return true;
    const key = JSON.stringify(r);
    const twins = posted.get(key) ?? 0;
    if (twins > 0) posted.set(key, twins - 1);
    return twins === 0;
  });
}

/** one row of the answer */
function parseRow(t: unknown, account: string): Txn {
  // a payment, interest or reinvestment (category DV), paid or announced ("... PENDING REINVESTMENT ..."), is dated by
  // the day it posts, as Fidelity lists it (Dec-02 for a dividend as of Nov-27); every other row by the day it was traded
  const traded = num(at(t, 'dateDetail', 'tradedDate')) || num(at(t, 'date'));
  const posted = num(at(t, 'dateDetail', 'postedDate'));
  const byPost = (str(at(t, 'catDetail', 'txnCatCode')) === 'DV' || PENDING_ROW.test(str(at(t, 'description')))) && posted > 0;
  const date = nyDate(byPost ? posted : traded);
  const asOf = byPost && traded ? nyDate(traded) : date;
  return {
    account: str(at(t, 'acctNum')) || account,
    date,
    ...(asOf !== date ? { traded: asOf } : {}),
    mnemonic: str(at(t, 'brokerageDetail', 'additionalDetail', 'mnemonic')),
    cat: str(at(t, 'catDetail', 'txnCatCode')),
    sub: str(at(t, 'catDetail', 'txnSubCatCode')),
    dir: str(at(t, 'brokerageDetail', 'additionalDetail', 'depositWithdrawalCode')),
    symbol: str(at(t, 'securityDetail', 'symbol')),
    qty: num(at(t, 'quantity')),
    net: num(at(t, 'amtDetail', 'net')),
    desc: str(at(t, 'description')),
    cancelled: at(t, 'brokerageDetail', 'isCancelled') === true,
    ...(num(at(t, 'amtDetail', 'price')) > 0 ? { price: num(at(t, 'amtDetail', 'price')) } : {}),
    ...(str(at(t, 'securityDetail', 'cusip')) ? { cusip: str(at(t, 'securityDetail', 'cusip')) } : {}),
  };
}

/** month windows from `from` to `to`, days never shared */
export function monthWindows(from: string, to: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  let start = from;
  while (start <= to) {
    const [y, m] = start.split('-').map(Number) as [number, number];
    const monthEnd = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    const end = monthEnd < to ? monthEnd : to;
    out.push([start, end]);
    start = addDays(end, 1);
  }
  return out;
}

/** a window split in two halves of days, or null for a single day */
export function splitWindow([from, to]: [string, string]): Array<[string, string]> | null {
  if (from >= to) return null;
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
  const mid = addDays(from, Math.floor(days / 2));
  return [[from, mid], [addDays(mid, 1), to]];
}

/** the day after every day: a window that ends here takes the rows dated ahead too (pending payments) */
export const OPEN_END = '9999-12-31';
/** what makes two rows the same row of Fidelity's history */
export const rowKey = (r: Txn): string => [r.account, r.date, r.mnemonic, r.cat, r.sub, r.dir, r.symbol, r.qty, r.net, r.desc, r.cancelled].join('|');
/**
 * The stored rows with one account's window [from, to] replaced by a fresh read of it. A read can bring a row dated
 * before the window: Fidelity finds rows by the day they post, while a foreign tax or a fee is dated by its trade day,
 * days earlier. Its stored copies go and the fresh ones stay, so every recent read does not add one more copy (owner
 * 2026-12-07: a tax of one payment was shown four, then five times over)
 */
export function replaceWindow(rows: Txn[], account: string, from: string, to: string, fresh: Txn[]): Txn[] {
  const early = new Set(fresh.filter((r) => r.date < from).map(rowKey));
  return rows.filter((r) => r.account !== account || (r.date < from ? !early.has(rowKey(r)) : r.date > to)).concat(fresh)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.account < b.account ? -1 : a.account > b.account ? 1 : 0));
}

/**
 * What a payment into an account is (architect review 2026-12-08, FIN6), by Fidelity's words, whatever its category:
 * a capital gain distribution of a fund ("LONG-TERM CAP GAIN ...", "SHORT-TERM CAP GAIN ..."), a return of capital
 * ("RETURN OF CAPITAL ...": the holder's own money back, it lowers the cost basis and is not income), else a dividend
 * (interest included: isInterest tells it apart)
 */
export type PayKind = 'dividend' | 'capgain' | 'roc';
const CAP_GAIN = /^\s*(?:(?:LONG|SHORT)[- ]?TERM\s+)?CAP(?:ITAL)?\.?\s+GAINS?\b/i;
const RETURN_OF_CAPITAL = /^\s*RETURN OF CAP(?:ITAL)?\b/i;
export const payKind = (desc: string): PayKind => (CAP_GAIN.test(desc) ? 'capgain' : RETURN_OF_CAPITAL.test(desc) ? 'roc' : 'dividend');
/** a payment into an account: cash in (D) of the DV category, not cancelled; a capital gain or a return of capital too */
export const isPaidIn = (t: Txn): boolean => t.cat === 'DV' && t.dir === 'D' && !t.cancelled;
/** dividends and interest paid into the accounts in [from, to]: a payment in (isPaidIn) that is not a capital gain or a return of capital */
export const isIncome = (t: Txn): boolean => isPaidIn(t) && payKind(t.desc) === 'dividend';
/** interest, not a dividend: Fidelity's INT, or a description that starts with INTEREST */
export const isInterest = (t: Txn): boolean => t.mnemonic === 'INT' || /^\s*INTEREST\b/i.test(t.desc);
export function incomeReceived(rows: Txn[], accounts: Set<string>, from: string, to: string, keep: (t: Txn) => boolean = () => true): number {
  const sum = rows.reduce((s, t) => (accounts.has(t.account) && t.date >= from && t.date <= to && isIncome(t) && keep(t) ? s + t.net : s), 0);
  return Math.round(sum * 100) / 100;
}

/** the parsed store, or null */
export function parseTxnStore(json: unknown): TxnStore | null {
  try {
    const s = typeof json === 'string' ? JSON.parse(json) : json;
    return s && s.version === 1 && Array.isArray(s.rows) && s.synced && typeof s.synced === 'object' ? (s as TxnStore) : null;
  } catch {
    return null;
  }
}
