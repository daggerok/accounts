/// <reference lib="esnext" />
import type { Account, Position } from '../../shared/model';
import { isIncome, isInterest, type Txn } from '../../shared/transactions';
import { shelterOf } from '../../shared/tax';
import { compareDividends, type DivSort, type Upcoming } from './dividends';
import { kindKeep } from './income';
import { securities, type Kind } from './derive';
import type { TaxSide } from './pair';
import type { UpcomingPart } from './upcoming-tax';

/**
 * The Past side of the dividends card (owner 2026-12-02: "for Past period we can have MTD which will have actual data
 * for already past pay dates, so it will tell us that amount of money was payed already"). Which date puts a dividend
 * in the window [from, to] (to = today, included) is the date chip chosen in the order (owner 2026-12-02: "if we have
 * selected ex. date - we want ex. date be that measurement for today including, of payout date then for payout and of
 * both then any of these"): the ex date (earned, paid or not yet), the pay date (paid), either one; no date chip = the
 * pay date.
 * Two sources: the payments of the transactions history (the money, the pay date; no ex date) and each held position's
 * last known dividend (its ex and pay date, the amount at today's shares). A position's dividend whose ex date has
 * passed is matched to the account's first payment of the ticker on or after that ex date: then it is paid, with the
 * real money and day; else it is earned and still to come, at the estimate
 */
interface PastBy { ex: boolean; pay: boolean }
export const pastBy = (sorts: readonly DivSort[]): PastBy => {
  const ex = sorts.indexOf('exDate') >= 0;
  const pay = sorts.indexOf('payDate') >= 0;
  return ex || pay ? { ex, pay } : { ex: false, pay: true };
};

/** one ticker: `u.payout` everything in the window, `due` the part not paid yet (an estimate) */
export interface PaidRow { u: Upcoming; due: number; payments: number; accounts: number }
interface Part { account: string; symbol: string; ex?: string; pay?: string; usd: number; paid: boolean; tax: UpcomingPart }

const cents = (n: number): number => Math.round(n * 100) / 100;
const inside = (d: string | undefined, from: string, to: string): boolean => !!d && d >= from && d <= to;

/** every dividend part in the window, one per account and payment, with its tax part */
function pastParts(rows: readonly Txn[], accounts: readonly Account[], ps: Position[], kind: Kind, from: string, to: string, by: PastBy, sideOf: (symbol: string) => TaxSide | null): Part[] {
  const shelters = new Map(accounts.map((a) => [a.number, shelterOf(a)] as [string, ReturnType<typeof shelterOf>]));
  const keep = kindKeep(ps, kind);
  // a pending line ("DIV OF $x PENDING") carries no money yet: the position's estimate stands for it
  const pays = rows.filter((t) => shelters.has(t.account) && isIncome(t) && t.net !== 0 && keep(t)).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const used = new Set<Txn>();
  const out: Part[] = [];
  const paidTax = (t: Txn): UpcomingPart => shelters.get(t.account) ?? (t.qualified === 'yes' ? 'qualified' : t.qualified === 'no' ? 'ordinary' : isInterest(t) ? 'interest' : 'unmarked');
  // the held positions' dividends whose ex date has passed (today included)
  securities(ps).filter((p) => shelters.has(p.account) && keep(p) && p.exDate && p.exDate <= to).forEach((p) => {
    const t = pays.find((x) => !used.has(x) && x.account === p.account && x.symbol === p.symbol && x.date >= p.exDate!);
    if (t) used.add(t);
    const pay = t ? t.date : p.payDate;
    if (!((by.ex && inside(p.exDate, from, to)) || (by.pay && inside(pay, from, to)))) return;
    const usd = t ? t.net : p.dividendAmount !== undefined ? (p.quantity ?? 0) * p.dividendAmount : 0;
    if (!usd) return;
    out.push({ account: p.account, symbol: p.symbol, ex: p.exDate, pay, usd, paid: !!t, tax: t ? paidTax(t) : shelters.get(p.account) ?? sideOf(p.symbol) ?? 'unknown' });
  });
  // the other payments (sold tickers, interest, earlier dividends, a view with no Ex-date column) have no known ex date:
  // they count by their pay date, also when only Ex. date is chosen, so no money paid in the window is lost (owner
  // 2026-12-04: "no past as well")
  pays.filter((t) => !used.has(t) && inside(t.date, from, to)).forEach((t) => out.push({ account: t.account, symbol: t.symbol, pay: t.date, usd: t.net, paid: true, tax: paidTax(t) }));
  return out;
}

/** the past dividends one row a ticker: the money, the part still to come, the latest dates, payments and accounts */
export function paidDividends(rows: readonly Txn[], accounts: readonly Account[], ps: Position[], kind: Kind, from: string, to: string, by: PastBy, sideOf: (symbol: string) => TaxSide | null): PaidRow[] {
  const held = new Map<string, Position>();
  securities(ps).forEach((p) => { if (!held.has(p.symbol)) held.set(p.symbol, p); });
  const by2 = new Map<string, { usd: number; due: number; ex: string; pay: string; payments: number; accounts: Set<string> }>();
  pastParts(rows, accounts, ps, kind, from, to, by, sideOf).forEach((x) => {
    const cur = by2.get(x.symbol) ?? { usd: 0, due: 0, ex: '', pay: '', payments: 0, accounts: new Set<string>() };
    cur.usd += x.usd;
    if (!x.paid) cur.due += x.usd;
    if (x.ex && x.ex > cur.ex) cur.ex = x.ex;
    if (x.pay && x.pay > cur.pay) cur.pay = x.pay;
    cur.payments += 1;
    cur.accounts.add(x.account);
    by2.set(x.symbol, cur);
  });
  return Array.from(by2.entries()).map(([symbol, x]) => {
    const p = held.get(symbol) ?? { account: '', kind: 'position' as const, symbol, description: '', fields: {} };
    return { u: { ...p, symbol, exDate: x.ex || undefined, payDate: x.pay || undefined, shares: 0, payout: cents(x.usd) }, due: cents(x.due), payments: x.payments, accounts: x.accounts.size };
  });
}

/** the past money by tax for the Total's second line: only the parts with money, in their order */
export function paidTax(rows: readonly Txn[], accounts: readonly Account[], ps: Position[], kind: Kind, from: string, to: string, by: PastBy, sideOf: (symbol: string) => TaxSide | null): Array<{ part: UpcomingPart; usd: number }> {
  const sum = new Map<UpcomingPart, number>();
  pastParts(rows, accounts, ps, kind, from, to, by, sideOf).forEach((x) => sum.set(x.tax, (sum.get(x.tax) ?? 0) + x.usd));
  return (['free', 'deferred', 'qualified', 'ordinary', 'interest', 'unmarked', 'unknown'] as const).map((part) => ({ part, usd: cents(sum.get(part) ?? 0) })).filter((p) => p.usd !== 0);
}

/** the past rows in the chosen order: a date the newest first (all are past), the rest as the upcoming ones; none chosen: the newest pay first */
export function sortPaid(rows: readonly PaidRow[], sorts: readonly DivSort[], today: string): PaidRow[] {
  const newest = (a?: string, b?: string): number => ((a ?? '') < (b ?? '') ? 1 : (a ?? '') > (b ?? '') ? -1 : 0);
  return rows.slice().sort((a, b) => {
    for (let i = 0; i < sorts.length; i++) {
      const s = sorts[i]!;
      const d = s === 'payDate' ? newest(a.u.payDate, b.u.payDate) : s === 'exDate' ? newest(a.u.exDate, b.u.exDate) : compareDividends(s, a.u, b.u, today);
      if (d) return d;
    }
    return newest(a.u.payDate, b.u.payDate) || (a.u.symbol < b.u.symbol ? -1 : a.u.symbol > b.u.symbol ? 1 : 0);
  });
}
