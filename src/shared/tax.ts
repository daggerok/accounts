/// <reference lib="esnext" />
// Qualified or not, for every dividend paid (owner 2026-11-28): Fidelity's own Tax Info YTD detail, the read-only
// request its "Ordinary dividends" page makes. One request for several accounts brings every payment of one year (the
// earlier years too, and the retirement accounts) with its 1099-DIV box: 1B is a qualified dividend, 1C a
// non-qualified one (a payment is never split between the two: seen live 2026-11-28, 2,147 payments). The answer has no ticker; a payment is the transaction of the same
// account, day and CUSIP (all 2,147 matched). The numbers are preliminary until the 1099 comes: the whole year is read
// again every day and the marks are put anew. Framework-free: the userscript reads and marks, the viewer shows
import type { Txn } from './transactions';
import { isPaidIn } from './transactions';

export const TAX_DETAIL_URL = '/ftgw/digital/api-ytd-tax-info/api/tax-info-detail/v1';
export type Qualified = 'yes' | 'no';
/** `account|day|cusip` -> the mark of the payments of that security in that account that day */
type TaxMarks = Record<string, Qualified>;
/** `years`: per account, the years whose tax info was read (a past year is read once, then kept) */
export interface TaxStore { version: 2; at: string; years: Record<string, number[]>; marks: TaxMarks }

const BOX: Partial<Record<string, Qualified>> = { '1B': 'yes', '1C': 'no' };
export const taxKey = (account: string, day: string, cusip: string): string => `${account}|${day}|${cusip}`;

/**
 * An account whose dividends are not taxed as they are paid (owner 2026-11-29: "even if its roth we can use something
 * like Roth or Zero taxes ... but not empty value"): `free` for a Roth, a health savings or a 529 account (no tax on
 * what it earns), `deferred` for the other retirement accounts (taxed when the money is taken out); null for a taxable one
 */
export type Shelter = 'free' | 'deferred';
// The account's own name counts too: Fidelity's type of a Roth may say only "IRA" while the owner's name says "ROTH IRA"
// (owner 2026-11-29: a Roth read as tax-deferred, "tax deferred is the traditional IRA, a Roth is zero taxes")
export function shelterOf(a: { type?: string; group?: string; name?: string }): Shelter | null {
  const words = `${a.type ?? ''} ${a.group ?? ''} ${a.name ?? ''}`;
  if (/\bROTH\b|\bHSA\b|health savings|\b529\b/i.test(words)) return 'free';
  return /\b(IRA|401\s*\(?K\)?|403\s*\(?B\)?|SEP|KEOGH)\b|retire/i.test(words) ? 'deferred' : null;
}
export const taxable = (a: { type?: string; group?: string; name?: string }): boolean => shelterOf(a) === null;

/**
 * The years to ask for now, oldest first: the current one always (it grows and may be reclassified); the last one too
 * while its 1099 may still change (every day January to March), then on the 1st and the 15th of each month for a
 * corrected 1099 (owner 2026-12-01: a payment that turns qualified or non-qualified later must be shown "as soon as we
 * know"), or when an account lacks it; each older year since `first` once. A read replaces that year's marks
 * (mergeMarks) and the rows take the new ones (markQualified), so a changed mark shows on the next read
 */
export function yearsToRead(first: number, today: string, accounts: ReadonlyArray<{ number: string }>, have: Record<string, number[]>): number[] {
  const now = Number(today.slice(0, 4));
  const day = Number(today.slice(8, 10));
  const early = Number(today.slice(5, 7)) <= 3 || day === 1 || day === 15;
  const out: number[] = [];
  for (let y = Math.min(first, now); y <= now; y++) {
    const kept = accounts.every((a) => (have[a.number] ?? []).indexOf(y) >= 0);
    if (y === now || !kept || (y === now - 1 && early)) out.push(y);
  }
  return out;
}

/** the request body: every 1099-DIV payment of these accounts in one year (box 1A, the ordinary dividends, holds 1B and 1C) */
export function taxRequest(accounts: ReadonlyArray<{ number: string }>, year: number): unknown {
  return { parameters: { acctDetails: accounts.map((a) => ({ acctNum: a.number })), taxYear: year, formType: '1099-DIV', boxNumber: '1A' } };
}

const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const amountOf = (v: unknown): number => { const n = typeof v === 'number' ? v : Number(str(v).replace(/[$,]/g, '')); return Number.isFinite(n) ? Math.abs(n) : 0; };
/**
 * The marks of one answer: its dated payment lines (recordType C) of box 1B or 1C. Totals and per-security sums (A, B)
 * and other boxes are left out. Throws when the answer has no accounts list (Fidelity changed it). `conflicts`: the
 * payments listed in both boxes (review FIN11: after the 1099 a $10 payment may be $8 in 1B and $2 in 1C); one mark per
 * payment, so the box with more dollars wins, and the Taxes page checks the marked sum against box 1B
 */
export function parseTaxDetail(json: unknown): { marks: TaxMarks; conflicts: number } {
  const list = (json as { data?: { getTaxInfoDetail?: { taxActivityDetails?: { acctDetails?: unknown } } } } | null)?.data?.getTaxInfoDetail?.taxActivityDetails?.acctDetails;
  if (!Array.isArray(list)) throw new Error('tax info: no acctDetails in the answer');
  // dollars per payment and box, then one mark each
  const dollars: Record<string, Partial<Record<Qualified, number>>> = {};
  list.forEach((a) => {
    const account = str((a as { acctNum?: unknown } | null)?.acctNum);
    const items = (a as { taxIncomeDetails?: unknown } | null)?.taxIncomeDetails;
    if (!account || !Array.isArray(items)) return;
    items.forEach((i) => {
      const it = (i ?? {}) as Record<string, unknown>;
      const mark = BOX[str(it.boxNumber)];
      const day = str(it.entryDate).slice(0, 10);
      const cusip = str(it.cusip);
      if (it.recordType !== 'C' || !mark || !cusip || !/^\d{4}-\d\d-\d\d$/.test(day)) return;
      const key = taxKey(account, day, cusip);
      const d = dollars[key] ?? (dollars[key] = {});
      d[mark] = (d[mark] ?? 0) + amountOf(it.transactionAmount);
    });
  });
  const marks: TaxMarks = {};
  let conflicts = 0;
  Object.keys(dollars).forEach((k) => {
    const { yes, no } = dollars[k]!;
    if (yes !== undefined && no !== undefined) conflicts += 1;
    marks[k] = no === undefined || (yes !== undefined && yes >= no) ? 'yes' : 'no';
  });
  return { marks, conflicts };
}

/**
 * The transactions with the marks put on: a dividend or interest of an account and a year whose tax info was read
 * (`years`) carries `qualified` when Fidelity lists it, and none otherwise (a pending payment, a mark Fidelity took
 * back). Rows of an account or a year not read keep what they have. A row that does not change is the same object,
 * and the same array comes back when nothing changed
 */
export function markQualified(rows: Txn[], marks: TaxMarks, years: Record<string, number[]>): Txn[] {
  let changed = false;
  const out = rows.map((r) => {
    // the tax info names a payment by its "as of" day (Txn.traded) when it has one, else by the day it posted
    const day = r.traded ?? r.date;
    if ((years[r.account] ?? []).indexOf(Number(day.slice(0, 4))) < 0 && (years[r.account] ?? []).indexOf(Number(r.date.slice(0, 4))) < 0) return r;
    const mark = isPaidIn(r) && r.cusip ? (marks[taxKey(r.account, day, r.cusip)] ?? marks[taxKey(r.account, r.date, r.cusip)]) : undefined;
    if (r.qualified === mark) return r;
    changed = true;
    const { qualified: _old, ...rest } = r;
    return mark ? { ...rest, qualified: mark } : rest;
  });
  return changed ? out : rows;
}

/** the marks after a read of one year of some accounts: theirs of that year are replaced, every other mark is kept */
export function mergeMarks(old: TaxMarks, fresh: TaxMarks, asked: ReadonlyArray<{ number: string }>, year: number): TaxMarks {
  const mine = new Set(asked.map((a) => a.number));
  const out: TaxMarks = {};
  Object.keys(old).forEach((k) => {
    const [account, day] = k.split('|');
    if (!(mine.has(account!) && Number(day!.slice(0, 4)) === year)) out[k] = old[k]!;
  });
  return Object.assign(out, fresh);
}
/** the years read per account after one more year was read for some of them */
export function withYear(have: Record<string, number[]>, asked: ReadonlyArray<{ number: string }>, year: number): Record<string, number[]> {
  const out: Record<string, number[]> = { ...have };
  asked.forEach((a) => { const ys = out[a.number] ?? []; out[a.number] = ys.indexOf(year) >= 0 ? ys : ys.concat(year).sort((x, y) => x - y); });
  return out;
}

/** the parsed store, or null */
export function parseTaxStore(json: unknown): TaxStore | null {
  try {
    const s = typeof json === 'string' ? JSON.parse(json) : json;
    const obj = (x: unknown): boolean => !!x && typeof x === 'object' && !Array.isArray(x);
    return s && s.version === 2 && obj(s.years) && obj(s.marks) ? (s as TaxStore) : null;
  } catch {
    return null;
  }
}

/** how a symbol's dividends were taxed, from the marked payments: all qualified, none, or some of each */
type QualifiedKind = 'yes' | 'no' | 'mixed';
/** `held`: the non-qualified payments made after the shares sat in the account HELD_DAYS or more, so the holding period
 * could not be the reason: the security pays ordinary dividends for sure */
export interface QualifiedOf { kind: QualifiedKind; yes: number; no: number; held: number }
/**
 * A dividend is qualified only for shares held more than 60 days within the 121 days around the ex date: a payment that
 * comes 121 days or more after the account first had the security passed that test, unless the shares were sold and
 * bought back (owner 2026-12-01: "likely only for the stuff we recently bought ... or qualification holding period is
 * not yet reached")
 */
const HELD_DAYS = 121;
const DAY_MS = 86_400_000;
/** per ticker, over the marked payments of these rows (every account: the kind belongs to the security) */
export function qualifiedBySymbol(rows: readonly Txn[]): Map<string, QualifiedOf> {
  // the first day each account had each security: its earliest row of any kind (a buy, a transfer in, a payment)
  const first = new Map<string, string>();
  rows.forEach((r) => {
    if (!r.symbol || r.cancelled) return;
    const k = `${r.account}|${r.symbol}`;
    const d = first.get(k);
    if (!d || r.date < d) first.set(k, r.date);
  });
  const out = new Map<string, QualifiedOf>();
  rows.forEach((r) => {
    if (!r.qualified || !r.symbol || r.cancelled) return;
    const cur = out.get(r.symbol) ?? { kind: r.qualified, yes: 0, no: 0, held: 0 };
    if (r.qualified === 'yes') cur.yes += 1;
    else {
      cur.no += 1;
      const since = first.get(`${r.account}|${r.symbol}`) ?? r.date;
      if ((Date.parse(r.date) - Date.parse(since)) / DAY_MS >= HELD_DAYS) cur.held += 1;
    }
    cur.kind = cur.yes && cur.no ? 'mixed' : cur.yes ? 'yes' : 'no';
    out.set(r.symbol, cur);
  });
  return out;
}
