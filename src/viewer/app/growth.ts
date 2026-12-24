/// <reference lib="esnext" />
import type { TxnStore } from '../../shared/transactions';
import { addMonths } from '../../shared/dates';
import { closeOn, type SymbolCloses } from '../../shared/closes';
import { sinceBase, type Point } from '../../shared/history';
import { t } from './i18n';
import type { Flow } from './pnl';

// The Growth analytics page (owner 2026-12-21, after Snowball): the rules of its charts, pure. Everything comes from the
// daily balance history and the money in and out the app already has (the Summary balance card's); the S&P 500 line beside
// the growth is the stored daily closes of SPY (shared/closes.ts), never worked out where a close is missing

export const GROWTH_PERIODS = ['1m', '3m', '6m', 'ytd', '1y', 'all'] as const;
export type GrowthPeriod = (typeof GROWTH_PERIODS)[number];
/** the pill text of a period (Growth analytics and Metrics) */
export const periodName = (p: GrowthPeriod): string => (p === 'ytd' ? t('YTD') : p === 'all' ? t('All') : p.toUpperCase());

/** the day a period is counted from, back from the last point (YTD: December 31 of the year before); its base is the last
 * balance on or before it (shared/history.ts sinceBase), as on Summary; `all` = the first point */
export function growthStart(period: GrowthPeriod, last: string, first: string): string {
  if (period === 'all') return first;
  if (period === 'ytd') return `${Number(last.slice(0, 4)) - 1}-12-31`;
  return addMonths(last, -({ '1m': 1, '3m': 3, '6m': 6, '1y': 12 })[period]);
}

/** the periods the history covers in full (its first point is not after the period's start), `all` always */
export function coveredPeriods(points: readonly Point[]): GrowthPeriod[] {
  if (points.length === 0) return [];
  const first = points[0]!.date;
  const last = points[points.length - 1]!.date;
  return GROWTH_PERIODS.filter((p) => p === 'all' || growthStart(p, last, first) >= first);
}

/** what a line chart of the page shows: a period of the pills or the dates typed by hand */
export type LinePeriod = GrowthPeriod | 'custom';
export interface DayRange { from: string; to: string }
const ISO = /^\d{4}-\d{2}-\d{2}$/;
/**
 * The first and the last day a line chart shows. Typed dates are kept inside the history (`first` to `last`), a missing one
 * is the history's own end, two in the wrong order are put right; a period ends at the last point. No history: no days
 */
export function lineRange(period: LinePeriod, first: string, last: string, from = '', to = ''): DayRange {
  if (!first || !last) return { from: '', to: '' };
  if (period !== 'custom') return { from: growthStart(period, last, first), to: last };
  const inside = (day: string, none: string): string => (!ISO.test(day) ? none : day < first ? first : day > last ? last : day);
  const a = inside(from, first);
  const b = inside(to, last);
  return a <= b ? { from: a, to: b } : { from: b, to: a };
}

/** typed dates a chart can show: two whole days inside the history (`within`), the first not after the last */
export const rangeFits = (r: DayRange, within: DayRange): boolean => ISO.test(r.from) && ISO.test(r.to) && r.from >= within.from && r.to <= within.to && r.from <= r.to;

/** the points of a range of days: from its base (sinceBase) to its last day, both in it */
export const pointsIn = (points: readonly Point[], r: DayRange): Point[] => sinceBase(points, r.from).filter((p) => p.date <= r.to);

/**
 * The benchmark on the days of a line: the stored close of each day (a weekend or a holiday takes the last close before
 * it, at most a week back), 100 at the first point. The price only, no dividends. Null when any day has no close: a line
 * over a part of the period would compare two different spans
 */
export function benchmarkLine(series: SymbolCloses | undefined, points: readonly Point[]): Point[] | null {
  if (!series || points.length < 2) return null;
  const out: Point[] = [];
  for (const p of points) {
    const c = closeOn(series, p.date);
    if (!c) return null;
    out.push({ date: p.date, value: c.close });
  }
  return rebase(out);
}

/**
 * The money put in by day: at each point the sum of every flow up to its date (the first balance counts as put in, as
 * fidelityFlows writes it), so the line says what you invested, deposits minus withdrawals, never a market result
 */
export function investedLine(points: readonly Point[], flows: readonly Flow[]): Point[] {
  const sorted = flows.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  let i = 0;
  let sum = 0;
  return points.map((p) => {
    while (i < sorted.length && sorted[i]!.date <= p.date) { sum += sorted[i]!.net; i += 1; }
    return { date: p.date, value: Math.round(sum * 100) / 100 };
  });
}

/**
 * Growth of the portfolio as an index (time-weighted: the money put in or out does not count as a result): 100 at the
 * first point, each next point = the last one times (value less the flows of that stretch) over the previous value. A
 * previous value of 0 or less carries the index on. Flows of the first point's day and earlier are the start itself
 */
export function growthIndex(points: readonly Point[], flows: readonly Flow[]): Point[] {
  if (points.length === 0) return [];
  const out: Point[] = [{ date: points[0]!.date, value: 100 }];
  for (let k = 1; k < points.length; k += 1) {
    const prev = points[k - 1]!;
    const cur = points[k]!;
    const moved = flows.filter((f) => f.date > prev.date && f.date <= cur.date).reduce((s, f) => s + f.net, 0);
    const before = out[k - 1]!.value;
    out.push({ date: cur.date, value: prev.value > 0 ? before * ((cur.value - moved) / prev.value) : before });
  }
  return out;
}

/** an index rebased to 100 at its first point: the line of a period */
export function rebase(index: readonly Point[]): Point[] {
  const base = index[0]?.value;
  return base ? index.map((p) => ({ date: p.date, value: (p.value / base) * 100 })) : [];
}

/** the change of a rebased index over its points, in percent; null under two points */
export const indexChange = (index: readonly Point[]): number | null => (index.length < 2 ? null : index[index.length - 1]!.value / index[0]!.value * 100 - 100);

/** whether the money in and out of the shown accounts is known: the transactions of each one were read. Every number
 * that sets deposits and withdrawals aside (TWR, XIRR, Sharpe, Sortino, Growth analytics) needs it */
export const flowsRead = (store: Pick<TxnStore, 'synced'> | null, accounts: readonly string[]): boolean => !!store && accounts.every((n) => !!store.synced[n]);
/** what a card says instead of such a number */
export const noTxnsText = (): string => t('Not enough data: the transactions of every shown account are needed: open Fidelity once and let the script read them');

/** the TWR of the period from the last balance on or before `from`, or what is missing for it. Without the transactions of every shown account (`read`) the
 * deposits and withdrawals are unknown and would count as return, so there is no number */
export type PeriodTwr = { pct: number } | { missing: 'balances' | 'transactions' };
export function periodTwr(index: readonly Point[], from: string, read: boolean): PeriodTwr {
  const pct = indexChange(rebase(sinceBase(index, from)));
  if (pct === null) return { missing: 'balances' };
  return read ? { pct } : { missing: 'transactions' };
}

export interface YearReturn { year: string; pct: number; partial: boolean }

/** the return of each calendar year from the growth index: from the year's first point (the last point of the year before, if any) to its last; the first year and a year not over are partial */
export function yearReturns(index: readonly Point[]): YearReturn[] {
  const years = Array.from(new Set(index.map((p) => p.date.slice(0, 4)))).sort();
  const first = index[0]?.date.slice(0, 4);
  const lastYear = index[index.length - 1]?.date.slice(0, 4);
  const lastDay = index[index.length - 1]?.date ?? '';
  return years.map((year, n) => {
    const inYear = index.filter((p) => p.date.startsWith(year));
    const base = n > 0 ? index.filter((p) => p.date < `${year}-01-01`).pop()!.value : inYear[0]!.value;
    const end = inYear[inYear.length - 1]!.value;
    return { year, pct: (end / base) * 100 - 100, partial: year === first || (year === lastYear && lastDay < `${year}-12-25`) };
  });
}

/** the gain over the money put in, in percent; null when nothing is put in (no base to divide by) */
export const gainPct = (gain: number | null, invested: number | null | undefined): number | null => (gain !== null && typeof invested === 'number' && invested > 0 ? (gain / invested) * 100 : null);
