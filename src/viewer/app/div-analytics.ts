/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import { addDays, addMonths } from '../../shared/dates';
import { isIncome, isInterest, type Txn } from '../../shared/transactions';
import { bySymbol, securities, securityKind, type SecurityKind } from './derive';
import type { DividendHistory } from '../../shared/dividend-history';
import { comingPays } from './payout-type';

// The Dividends analytics page (owner 2026-12-21, after Snowball's dividend pages): every number is worked out from what
// the app already has: the positions (Fidelity's estimated annual income, value, cost basis, pay date and step) and the
// transactions history (the dividends really paid). No dividend rating here (the Dividend quality card is app/dividend-quality.ts). Pure:
// ui/DivAnalytics.tsx and its cards only draw

const cents = (n: number): number => Math.round(n * 100) / 100;
const hundredth = (n: number): number => Math.round(n * 100) / 100;

/** a dividend paid into the shown accounts: interest is not one */
export const isDividend = (t: Txn): boolean => isIncome(t) && !isInterest(t);

// ---- yield (positions) ------------------------------------------------------------------------------------------------

/** the portfolio yield (the estimated annual income over the value of the securities) and the yield on cost (over the cost basis of the securities with one, a security that pays nothing counts as 0), in percent; null while there is nothing to divide */
export interface YieldFigures { income: number; yield: number | null; onCost: number | null }

export function yieldFigures(ps: readonly Position[]): YieldFigures {
  let income = 0; let value = 0; let costIncome = 0; let cost = 0;
  securities([...ps]).forEach((p) => {
    const v = p.currentValue ?? 0;
    const i = p.estAnnualIncome ?? 0;
    value += v;
    income += i;
    if (p.costBasisTotal !== undefined && p.costBasisTotal > 0) { cost += p.costBasisTotal; costIncome += i; }
  });
  return { income: cents(income), yield: value > 0 && income > 0 ? hundredth((income / value) * 100) : null, onCost: cost > 0 ? hundredth((costIncome / cost) * 100) : null };
}

/** one holding of the per-security charts: the symbol across the shown accounts */
export interface Holding { symbol: string; description: string; kind: SecurityKind; value: number; income: number; yield: number | null; onCost: number | null }

/** the holdings that pay (an estimated annual income above 0), by symbol across the accounts, the largest income first */
export function holdings(ps: readonly Position[]): Holding[] {
  return bySymbol(securities([...ps])).map((g) => {
    const value = g.reduce((s, p) => s + (p.currentValue ?? 0), 0);
    const income = g.reduce((s, p) => s + (p.estAnnualIncome ?? 0), 0);
    const costed = g.filter((p) => p.costBasisTotal !== undefined && p.costBasisTotal > 0);
    const cost = costed.reduce((s, p) => s + p.costBasisTotal!, 0);
    const costedIncome = costed.reduce((s, p) => s + (p.estAnnualIncome ?? 0), 0);
    return { symbol: g[0]!.symbol, description: g[0]!.description, kind: securityKind(g[0]!), value, income: cents(income), yield: value > 0 ? hundredth((income / value) * 100) : null, onCost: cost > 0 ? hundredth((costedIncome / cost) * 100) : null };
  }).filter((h) => h.income > 0).sort((a, b) => b.income - a.income);
}

/** the metric of the per-holding bars: the yield, the yield on cost or the annual income in dollars */
export const METRICS = ['yield', 'onCost', 'income'] as const;
export type Metric = (typeof METRICS)[number];
export const metricOf = (h: Holding, m: Metric): number | null => (m === 'yield' ? h.yield : m === 'onCost' ? h.onCost : h.income);

/** the holdings by the metric, the largest first; a holding with no number for it is left out */
export function rankBy(hs: readonly Holding[], m: Metric): Array<Holding & { of: number }> {
  return hs.flatMap((h) => { const of = metricOf(h, m); return of === null ? [] : [{ ...h, of }]; }).sort((a, b) => b.of - a.of);
}

/** the share of each paying holding in the annual income (the diversification donut and its list) */
export interface IncomeShare { name: string; value: number; pct: number; description: string }
export function incomeShares(hs: readonly Holding[]): IncomeShare[] {
  const total = hs.reduce((s, h) => s + h.income, 0);
  return hs.map((h) => ({ name: h.symbol, description: h.description, value: h.income, pct: total > 0 ? (h.income / total) * 100 : 0 }));
}

// ---- dividends paid (transactions) ------------------------------------------------------------------------------------

const month = (iso: string): string => iso.slice(0, 7);
const inShown = (t: Txn, numbers: ReadonlySet<string>, from: string, to: string): boolean => numbers.has(t.account) && t.date >= from && t.date <= to && isDividend(t);

/** the dividends paid in [from, to], by calendar month (YYYY-MM) */
export function paidByMonth(rows: readonly Txn[], numbers: ReadonlySet<string>, from: string, to: string): Map<string, number> {
  const m = new Map<string, number>();
  rows.forEach((t) => { if (inShown(t, numbers, from, to)) m.set(month(t.date), (m.get(month(t.date)) ?? 0) + t.net); });
  return m;
}

/** every month from `from`'s to `to`'s, oldest first, with the dollars (0 for a month with no payment) */
export function monthSeries(by: ReadonlyMap<string, number>, from: string, to: string): Array<{ month: string; usd: number }> {
  const out: Array<{ month: string; usd: number }> = [];
  for (let d = `${month(from)}-01`; month(d) <= month(to); d = addMonths(d, 1)) out.push({ month: month(d), usd: cents(by.get(month(d)) ?? 0) });
  return out;
}

/** the dividends paid in [from, to] by symbol, the largest first, with the share of the total */
export function paidBySymbol(rows: readonly Txn[], numbers: ReadonlySet<string>, from: string, to: string): Array<{ symbol: string; usd: number; pct: number }> {
  const m = new Map<string, number>();
  rows.forEach((t) => { if (inShown(t, numbers, from, to)) m.set(t.symbol, (m.get(t.symbol) ?? 0) + t.net); });
  const total = Array.from(m.values()).reduce((s, v) => s + v, 0);
  return Array.from(m.entries()).map(([symbol, usd]) => ({ symbol, usd: cents(usd), pct: total > 0 ? (usd / total) * 100 : 0 })).filter((x) => x.usd !== 0).sort((a, b) => b.usd - a.usd);
}

/** the sum of the dividends paid in [from, to] */
export const paidTotal = (rows: readonly Txn[], numbers: ReadonlySet<string>, from: string, to: string): number =>
  cents(rows.reduce((s, t) => (inShown(t, numbers, from, to) ? s + t.net : s), 0));

/** the change from `before` to `now` in percent; null when there was nothing before to compare with */
export const changePct = (now: number, before: number): number | null => (before > 0 ? hundredth(((now - before) / before) * 100) : null);

/** a figure with the same span of the year before: `change` is null unless the history reaches back to the start of that earlier span */
export interface Compared { usd: number; before: number; change: number | null }

/** the year so far and the month so far, each against the same span a year or a month earlier */
export function comparisons(rows: readonly Txn[], numbers: ReadonlySet<string>, today: string, earliest: string | null): { year: Compared; month: Compared } {
  const span = (from: string, prevFrom: string, prevTo: string): Compared => {
    const usd = paidTotal(rows, numbers, from, today);
    const before = paidTotal(rows, numbers, prevFrom, prevTo);
    return { usd, before, change: earliest !== null && earliest <= prevFrom ? changePct(usd, before) : null };
  };
  const y = today.slice(0, 4);
  return {
    year: span(`${y}-01-01`, addMonths(`${y}-01-01`, -12), addMonths(today, -12)),
    month: span(`${month(today)}-01`, addMonths(`${month(today)}-01`, -1), addMonths(today, -1)),
  };
}

/** the periods of the received card */
export const PERIODS = ['ytd', '1y', 'all'] as const;
export type Period = (typeof PERIODS)[number];
/** the first day of a period ending today; All starts at the first day of the history (today when there is none) */
export const periodStart = (p: Period, today: string, earliest: string | null): string =>
  p === 'ytd' ? `${today.slice(0, 4)}-01-01` : p === '1y' ? addDays(addMonths(today, -12), 1) : earliest ?? today;

/**
 * The average annual growth of what a symbol paid, by calendar years that are whole in the history: the first and the last
 * whole year with a payment, (last / first) ^ (1 / years) - 1, in percent. It is the growth of the money received, so it
 * includes shares bought; a symbol needs payments in two different whole years, else it has none
 */
export function growthBySymbol(rows: readonly Txn[], numbers: ReadonlySet<string>, today: string, earliest: string | null): Array<{ symbol: string; growth: number; from: number; to: number }> {
  if (earliest === null) return [];
  const thisYear = Number(today.slice(0, 4));
  const firstWhole = earliest <= `${earliest.slice(0, 4)}-01-07` ? Number(earliest.slice(0, 4)) : Number(earliest.slice(0, 4)) + 1;
  const by = new Map<string, Map<number, number>>();
  rows.forEach((t) => {
    if (!numbers.has(t.account) || !isDividend(t)) return;
    const y = Number(t.date.slice(0, 4));
    if (y < firstWhole || y >= thisYear) return;
    const years = by.get(t.symbol) ?? new Map<number, number>();
    years.set(y, (years.get(y) ?? 0) + t.net);
    by.set(t.symbol, years);
  });
  const out: Array<{ symbol: string; growth: number; from: number; to: number }> = [];
  by.forEach((years, symbol) => {
    const ys = Array.from(years.keys()).filter((y) => years.get(y)! > 0).sort((a, b) => a - b);
    const from = ys[0]; const to = ys[ys.length - 1];
    if (from === undefined || to === undefined || to === from) return;
    out.push({ symbol, growth: hundredth((Math.pow(years.get(to)! / years.get(from)!, 1 / (to - from)) - 1) * 100), from, to });
  });
  return out.sort((a, b) => b.growth - a.growth);
}

// ---- future payments (positions) --------------------------------------------------------------------------------------

/**
 * The payments of the next 12 months, by calendar month from this month's on (months before tomorrow carry only what is
 * still to come): each position's pay date stepped by its frequency, each paying the dividend per share (Fidelity's, else
 * the annual income split by the payments a year) times the shares held now. An estimate; a position with no pay date or
 * no step known is left out. A special dividend is counted once, never stepped (app/payout-type.ts comingPays)
 */
export function futureByMonth(ps: readonly Position[], today: string, history: DividendHistory = {}): { total: number; months: Array<{ month: string; usd: number }> } {
  const from = addDays(today, 1);
  const to = addMonths(today, 12);
  const by = new Map<string, number>();
  securities([...ps]).forEach((p) => {
    if (!p.quantity) return;
    comingPays(p, history, from, to).forEach((c) => by.set(month(c.date), (by.get(month(c.date)) ?? 0) + c.per * p.quantity!));
  });
  const months = monthSeries(by, today, to);
  return { total: cents(months.reduce((s, m) => s + m.usd, 0)), months };
}
