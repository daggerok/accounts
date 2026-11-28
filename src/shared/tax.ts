/// <reference lib="esnext" />
// Qualified or not, for every dividend paid this year (owner 2026-11-28): Fidelity's own Tax Info YTD detail, the
// read-only request its "Ordinary dividends" page makes. One request for several accounts brings every payment of the
// year with its 1099-DIV box: 1B is a qualified dividend, 1C a non-qualified one (a payment is never split between the
// two: seen live 2026-11-28, 2,147 payments). The answer has no ticker; a payment is the transaction of the same
// account, day and CUSIP (all 2,147 matched). The numbers are preliminary until the 1099 comes: the whole year is read
// again every day and the marks are put anew. Framework-free: the userscript reads and marks, the viewer shows
import type { Txn } from './transactions';
import { isIncome } from './transactions';

export const TAX_DETAIL_URL = '/ftgw/digital/api-ytd-tax-info/api/tax-info-detail/v1';
export type Qualified = 'yes' | 'no';
/** `account|day|cusip` -> the mark of the payments of that security in that account that day */
export type TaxMarks = Record<string, Qualified>;
export interface TaxStore { version: 1; year: number; at: string; marks: TaxMarks }

const BOX: Partial<Record<string, Qualified>> = { '1B': 'yes', '1C': 'no' };
export const taxKey = (account: string, day: string, cusip: string): string => `${account}|${day}|${cusip}`;

/**
 * An account whose dividends are taxed: not a retirement or a health savings one. There the mark means nothing for the
 * taxes, so those accounts are not asked for (owner 2026-11-28: the taxable accounts only)
 */
export const taxable = (a: { type?: string; group?: string; name?: string }): boolean => !/\b(IRA|ROTH|401\s*\(?K\)?|403\s*\(?B\)?|HSA|SEP|KEOGH)\b|retire|health savings/i.test(`${a.type ?? ''} ${a.group ?? ''}`);

/** the request body: every 1099-DIV payment of these accounts in one year (box 1A, the ordinary dividends, holds 1B and 1C) */
export function taxRequest(accounts: ReadonlyArray<{ number: string }>, year: number): unknown {
  return { parameters: { acctDetails: accounts.map((a) => ({ acctNum: a.number })), taxYear: year, formType: '1099-DIV', boxNumber: '1A' } };
}

const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
/**
 * The marks of one answer: its dated payment lines (recordType C) of box 1B or 1C. Totals and per-security sums (A, B)
 * and other boxes are left out. Throws when the answer has no accounts list (Fidelity changed it)
 */
export function parseTaxDetail(json: unknown): TaxMarks {
  const list = (json as { data?: { getTaxInfoDetail?: { taxActivityDetails?: { acctDetails?: unknown } } } } | null)?.data?.getTaxInfoDetail?.taxActivityDetails?.acctDetails;
  if (!Array.isArray(list)) throw new Error('tax info: no acctDetails in the answer');
  const marks: TaxMarks = {};
  list.forEach((a) => {
    const account = str((a as { acctNum?: unknown } | null)?.acctNum);
    const items = (a as { taxIncomeDetails?: unknown } | null)?.taxIncomeDetails;
    if (!account || !Array.isArray(items)) return;
    items.forEach((i) => {
      const it = (i ?? {}) as Record<string, unknown>;
      const mark = BOX[str(it.boxNumber)];
      const day = str(it.entryDate).slice(0, 10);
      const cusip = str(it.cusip);
      if (it.recordType === 'C' && mark && cusip && /^\d{4}-\d\d-\d\d$/.test(day)) marks[taxKey(account, day, cusip)] = mark;
    });
  });
  return marks;
}

/**
 * The transactions with the marks of `year` put on: a dividend or interest paid in that year carries `qualified` when
 * Fidelity's tax info lists it, and none otherwise (a pending payment, an account not asked for, a mark Fidelity took
 * back). Rows of other years keep what they have. A row that does not change is the same object, and the same array
 * comes back when nothing changed
 */
export function markQualified(rows: Txn[], marks: TaxMarks, year: number): Txn[] {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  let changed = false;
  const out = rows.map((r) => {
    if (r.date < from || r.date > to) return r;
    const mark = isIncome(r) && r.cusip ? marks[taxKey(r.account, r.date, r.cusip)] : undefined;
    if (r.qualified === mark) return r;
    changed = true;
    const { qualified: _old, ...rest } = r;
    return mark ? { ...rest, qualified: mark } : rest;
  });
  return changed ? out : rows;
}

/** the marks after a read of some accounts: theirs are replaced, those of the other accounts (another login) are kept */
export function mergeMarks(old: TaxMarks, fresh: TaxMarks, asked: ReadonlyArray<{ number: string }>): TaxMarks {
  const mine = new Set(asked.map((a) => a.number));
  const out: TaxMarks = {};
  Object.keys(old).forEach((k) => { if (!mine.has(k.slice(0, k.indexOf('|')))) out[k] = old[k]!; });
  return Object.assign(out, fresh);
}

/** the parsed store, or null */
export function parseTaxStore(json: unknown): TaxStore | null {
  try {
    const s = typeof json === 'string' ? JSON.parse(json) : json;
    return s && s.version === 1 && typeof s.year === 'number' && s.marks && typeof s.marks === 'object' && !Array.isArray(s.marks) ? (s as TaxStore) : null;
  } catch {
    return null;
  }
}

/** how a symbol's dividends were taxed, from the marked payments: all qualified, none, or some of each */
export type QualifiedKind = 'yes' | 'no' | 'mixed';
export interface QualifiedOf { kind: QualifiedKind; yes: number; no: number }
/** per ticker, over the marked payments of these rows (every account: the kind belongs to the security) */
export function qualifiedBySymbol(rows: readonly Txn[]): Map<string, QualifiedOf> {
  const out = new Map<string, QualifiedOf>();
  rows.forEach((r) => {
    if (!r.qualified || !r.symbol || r.cancelled) return;
    const cur = out.get(r.symbol) ?? { kind: r.qualified, yes: 0, no: 0 };
    if (r.qualified === 'yes') cur.yes += 1; else cur.no += 1;
    cur.kind = cur.yes && cur.no ? 'mixed' : cur.yes ? 'yes' : 'no';
    out.set(r.symbol, cur);
  });
  return out;
}

/** the dollars of the marked payments of some accounts in [from, to]: qualified, non-qualified */
export function qualifiedTotals(rows: readonly Txn[], accounts: Set<string>, from: string, to: string): { yes: number; no: number } {
  let yes = 0;
  let no = 0;
  rows.forEach((r) => {
    if (!r.qualified || r.cancelled || !accounts.has(r.account) || r.date < from || r.date > to) return;
    if (r.qualified === 'yes') yes += r.net; else no += r.net;
  });
  return { yes: Math.round(yes * 100) / 100, no: Math.round(no * 100) / 100 };
}
