/// <reference lib="esnext" />
// Daily account values, the data of Fidelity's own balance chart: POST /ftgw/digital/portfolio/api/BalanceHistory
// { range, acctList: [{ acctNum, acctType }] } -> { balHistoryDetail: { balances: [{ value, date: "MM/DD/YYYY" }] } }.
// Range 3Y = since the account opened (seen live 2026-11-23), 1M for the daily top-up. One series per account; a scope
// of several accounts is their sum by date. Periods (owner 2026-11-23): 1D..3Y, cut from the daily series
import { addDays, addMonths } from './dates';
import { oneOf } from './one-of';
export interface Point { date: string; value: number } // ISO date, dollars
export type History = Record<string, Point[]>; // account number -> points, oldest first

export const BALANCE_HISTORY_URL = '/ftgw/digital/portfolio/api/BalanceHistory';

/** a BalanceHistory answer -> points (ISO dates, oldest first); anything unreadable -> [] */
export function parseBalanceHistory(json: unknown): Point[] {
  const list = (json as { balHistoryDetail?: { balances?: unknown } } | null)?.balHistoryDetail?.balances;
  if (!Array.isArray(list)) return [];
  const out: Point[] = [];
  list.forEach((b) => {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String((b as { date?: unknown })?.date ?? ''));
    const v = (b as { value?: unknown })?.value;
    if (m && typeof v === 'number' && Number.isFinite(v)) out.push({ date: `${m[3]}-${m[1]}-${m[2]}`, value: v });
  });
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/**
 * The range of the next BalanceHistory read: no points, or the newest older than 25 days (the script paused longer than
 * the 1M top-up reaches) -> 3Y, the long range of the first read; else 1M. Owner 2026-12-07: no looksCut check and no
 * wider 10Y or 5Y read; the stored history keeps every day it ever got, so it grows past three years by itself, and a
 * deleted tab is rewritten from the script storage
 */
export function historyRange(points: Point[] | undefined, today: string): '3Y' | '1M' {
  const last = points?.length ? points[points.length - 1]!.date : '';
  return !last || last < addDays(today, -25) ? '3Y' : '1M';
}

/** stored points + new ones; a date seen again takes the new value */
function mergePoints(prev: Point[], next: Point[]): Point[] {
  const m = new Map(prev.map((p) => [p.date, p.value]));
  next.forEach((p) => m.set(p.date, p.value));
  return Array.from(m.entries()).map(([date, value]) => ({ date, value })).sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function mergeHistory(prev: History | undefined, next: History | undefined): History {
  const out: History = { ...(prev ?? {}) };
  Object.keys(next ?? {}).forEach((k) => { out[k] = mergePoints(out[k] ?? [], next![k]!); });
  return out;
}

/** the sum of several accounts by date: an account counts from its first point on, its last value carried over gaps */
/**
 * A series that starts at $0 the day before its first value (owner 2026-12-01: "first what I've opened was Roth IRA,
 * but when I opened it it was zero, so 7k appeared only after first contribution"): Fidelity's BalanceHistory has no
 * day with a zero balance, so it began at the first deposit as if the money had always been there. Nothing is added to
 * an empty series or one that starts at zero already
 */
export function withZeroStart(series: Point[]): Point[] {
  const first = series[0];
  if (!first || first.value === 0) return series;
  const before = new Date(Date.parse(`${first.date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  return [{ date: before, value: 0 }].concat(series);
}

export function combine(history: History | undefined, accounts: string[]): Point[] {
  const series = accounts.map((a) => history?.[a] ?? []).filter((s) => s.length);
  if (!series.length) return [];
  const dates = Array.from(new Set(series.reduce<string[]>((all, s) => all.concat(s.map((p) => p.date)), []))).sort();
  const idx = series.map(() => 0);
  const last: Array<number | null> = series.map(() => null);
  return dates.map((date) => {
    let sum = 0;
    series.forEach((s, i) => {
      while (idx[i]! < s.length && s[idx[i]!]!.date <= date) { last[i] = s[idx[i]!]!.value; idx[i]! += 1; }
      if (last[i] !== null) sum += last[i]!;
    });
    return { date, value: Math.round(sum * 100) / 100 };
  });
}

/** every step, shortest first (in a typical moment: periodsFor orders them by the series' own last day), on the card and in its ⤢ copy alike (owner 2026-11-28: the card shows the whole list too
 * and scrolls sideways for what does not fit) */
// 2Q is 6M and 3Q is 9M: one chip each, 6M/2Q and 9M/3Q (owner 2026-11-24)
// 6MTD and 9MTD (owner 2026-12-14, plan personal-perf-columns): this quarter so far plus one (2QTD) or two (3QTD) full
// quarters before it, each right before its interval
export const ALL_PERIODS = ['1D', '2D', '3D', 'WTD', '1W', '2W', '3W', 'MTD', '1M', '2M', '3M', 'QTD', '1Q', '4M', '5M', '6MTD', '6M', '7M', '8M', '9MTD', '3Q', '10M', '11M', 'YTD', '1Y', '2Y', '3Y', '5Y', '10Y', 'All'] as const;
// 5Y, 10Y and All (owner 2026-11-30: "In addition to 3Y add 5Y 10Y and All", on both Summary pages); All = the whole series
const LABELS: Partial<Record<string, string>> = { '6MTD': '6MTD/2QTD', '6M': '6M/2Q', '9MTD': '9MTD/3QTD', '3Q': '9M/3Q' };
/** the chip text of a period names both (6M/2Q, 9M/3Q); `short` is for a sentence (9M balance change) */
export const periodLabel = (p: string, short = false): string => (short ? (p === '3Q' ? '9M' : p) : LABELS[p] ?? p);
/** a period saved before the merge */
export const periodAlias = (p: string): string => (p === '2Q' ? '6M' : p === '9M' ? '3Q' : p === '2QTD' ? '6MTD' : p === '3QTD' ? '9MTD' : p);
export type Period = (typeof ALL_PERIODS)[number];
// on the TR columns of Positions only; the balance charts get them in a PR of their own (owner 2026-12-14): delete this list then
const CHART_LATER: readonly string[] = ['6MTD', '9MTD'];
/** the periods of the balance charts: ALL_PERIODS without CHART_LATER */
export const CHART_PERIODS: readonly Period[] = ALL_PERIODS.filter((p) => CHART_LATER.indexOf(p) < 0);

// a year period counts as covered when the series starts no later than a week after its start: a series that begins on
// the Monday after a weekend start still covers it
const COVER_SLACK_DAYS = 7;
/**
 * Whether a history from `first` to `last` covers a year period (1Y, 2Y, ... 10Y) in full, a week of slack; any other
 * period passes. ONE rule for the balance charts (periodsFor) and the Activity pages (app/activity.ts activityPeriods):
 * owner 2026-12-03, "similar approach like we are already using"
 */
export function coversPeriod(first: string, last: string, period: string): boolean {
  const y = /^(\d+)Y$/.exec(period);
  return !y || first <= addDays(addMonths(last, -12 * Number(y[1])), COVER_SLACK_DAYS);
}
/**
 * Periods shortest first (owner 2026-11-30: "if YTD is less then interval above, like for example 11M, then YTD must be
 * located before 11M"): WTD, MTD, QTD and YTD grow through their week, month, quarter and year, so each period is placed
 * by the day it starts from, the latest first; equal ones keep the list's order. `startOf` gives '' for All, so All is
 * the last
 */
export function shortestFirst<P extends string>(periods: readonly P[], startOf: (p: P) => string): P[] {
  return periods.map((p, i) => ({ p, i, b: startOf(p) })).sort((x, y) => (x.b === y.b ? x.i - y.i : x.b < y.b ? 1 : -1)).map((x) => x.p);
}
/**
 * The periods a series can show (owner 2026-11-30: "show 5Y and or 3Y and higher interval only if data exists for that,
 * if not then max interval for representation and All"): every year period the series covers in full, then All. The
 * shorter ones stay as they are, also for the month-end series of the 401k (owner: "keep as is"). Each placed by the base
 * point of its change on this series (periodSlice)
 */
export function periodsFor(series: Point[]): Period[] {
  if (series.length < 2) return CHART_PERIODS.slice();
  const first = series[0]!.date;
  const last = series[series.length - 1]!.date;
  return shortestFirst(CHART_PERIODS.filter((p) => coversPeriod(first, last, p)), (p) => (p === 'All' ? '' : periodSlice(series, p)[0]!.date));
}
/** the period drawn: the chosen one when the series has it, else All (the choice stays saved for a longer series) */
export const shownPeriod = (series: Point[], chosen: Period): Period => oneOf(periodsFor(series), chosen, 'All');

const utc = (s: string) => new Date(`${s}T00:00:00Z`);
/**
 * The points of a period, starting at its base point (the close the change is measured from): nD = the last n+1
 * closes; 1W..3Y = the last close on or before that many days, weeks, months, quarters or years back; WTD, MTD, QTD,
 * YTD = the last close before the week (Monday), month, quarter or year began. A series shorter than the period
 * starts at its first point
 */
// the days a daily series may lack between two closes and still count n closes as n days (a weekend and a holiday)
const DAYS_SLACK = 5;
/**
 * The day a period that ends on `last` begins: its base is the last close BEFORE this day. WTD, MTD, QTD, YTD: the Monday
 * of the week, the first day of the month, quarter or year; 6MTD and 9MTD: the first day of the quarter one or two back;
 * the rolling ones: the day after that many weeks, months, quarters or years back. '' for All and for the nD periods.
 * ONE rule for the balance charts (periodSlice) and the TR columns (app/total-return.ts)
 */
export function periodBefore(period: Period, last: string): string {
  if (period === 'All' || /^\d+D$/.test(period)) return '';
  const d = utc(last);
  const quarter = `${last.slice(0, 5)}${String(Math.floor(d.getUTCMonth() / 3) * 3 + 1).padStart(2, '0')}-01`;
  if (period === 'WTD') return addDays(last, -((d.getUTCDay() + 6) % 7));
  if (period === 'MTD') return `${last.slice(0, 8)}01`;
  if (period === 'QTD') return quarter;
  if (period === 'YTD') return `${last.slice(0, 4)}-01-01`;
  if (period === '6MTD') return addMonths(quarter, -3);
  if (period === '9MTD') return addMonths(quarter, -6);
  const n = Number(period.slice(0, -1));
  const unit = period.slice(-1);
  const back = unit === 'W' ? addDays(last, -7 * n) : unit === 'M' ? addMonths(last, -n) : unit === 'Q' ? addMonths(last, -3 * n) : addMonths(last, -12 * n);
  return addDays(back, 1); // on or before `back`
}
/**
 * The points a return since `day` is counted over: from the last one on or before `day`, its base (a weekend or a holiday
 * has no balance of its own, the move after it still belongs to the period), to the end. A series younger than `day`
 * starts at its first point. ONE rule for the balance charts (periodSlice) and TWR, XIRR and the lines (app/growth.ts)
 */
export function sinceBase(series: readonly Point[], day: string): Point[] {
  let base = 0;
  for (let i = series.length - 1; i >= 0; i--) { if (series[i]!.date <= day) { base = i; break; } }
  return series.slice(base);
}
export function periodSlice(series: Point[], period: Period): Point[] {
  if (series.length < 2 || period === 'All') return series.slice();
  const lastDate = series[series.length - 1]!.date;
  const nd = /^(\d+)D$/.exec(period);
  if (nd) {
    // n closes back, but never earlier than the last close a few days before n days back: a daily series gets its n
    // closes (weekends and a holiday fit in the slack), a series of month ends (the 401k) gets its last month end, not
    // n months (owner 2026-11-30: 3D sat between QTD and 2M on ADP and showed three months)
    const n = Number(nd[1]);
    const byCount = Math.max(0, series.length - 1 - n);
    const floor = addDays(lastDate, -(n + DAYS_SLACK));
    let byDate = 0;
    for (let i = series.length - 2; i >= 0; i--) { if (series[i]!.date <= floor) { byDate = i; break; } }
    return series.slice(Math.max(byCount, Math.min(byDate, series.length - 2)));
  }
  return sinceBase(series, addDays(periodBefore(period, lastDate), -1)); // base = the last point before the period's day
}

export interface Change { from: Point; to: Point; change: number; pct: number | null }

/**
 * The gain of a period with the money put in or taken out during it set aside (owner 2026-11-30, the 401k: "+6113%" was
 * the balance since the first month end, almost all of it contributions): end minus start minus the flows dated after
 * the start up to the end. All starts from nothing, so it equals the balance minus everything put in up to the last
 * point. The percent the Modified Dietz way (architect review 2026-12-08, FIN2; the same rule as app/series.ts
 * periodChange): over the start plus each flow weighed by the share of the period it was in, (end - date) / (end -
 * start) in days; All's period starts at its first point or its first flow, whichever is earlier. `flows`: dated
 * amounts, minus = out
 */
export function periodGain(series: Point[], flows: readonly { date: string; net: number }[], period: Period): Change | null {
  const slice = periodSlice(series, period);
  if (slice.length < 2) return null;
  const to = slice[slice.length - 1]!;
  const from = period === 'All' ? { date: '', value: 0 } : slice[0]!;
  const inside = flows.filter((f) => f.date > from.date && f.date <= to.date);
  const put = inside.reduce((s, f) => s + f.net, 0);
  const change = Math.round((to.value - from.value - put) * 100) / 100;
  const start = period === 'All' ? inside.reduce((d, f) => (f.date < d ? f.date : d), slice[0]!.date) : from.date;
  const base = from.value + inside.reduce((s, f) => s + f.net * dietzWeight(f.date, start, to.date), 0);
  return { from, to, change, pct: base > 0 ? (change / base) * 100 : null };
}
/** the days from `a` to `b` (minus when `b` is earlier) */
export const dayGap = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
// the share of a period a flow was in (Modified Dietz); a flow on or before the start weighs 1
export const dietzWeight = (day: string, start: string, end: string): number => Math.min(1, dayGap(day, end) / Math.max(1, dayGap(start, end)));

/** the balance change of a period of a series; null when the series is too short */

/** the value range a chart draws: a flat line gets 1 each way, then 5% of air on both sides */
export function valueRange(values: number[]): { min: number; max: number } {
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (max === min) { max += 1; min -= 1; }
  const span = max - min;
  return { min: min - span * 0.05, max: max + span * 0.05 };
}

/**
 * The value lines of a chart, top to bottom: the highest and the lowest value of the series and `n - 2` evenly between,
 * so the bottom line reads the first point of a growing series (owner 2026-12-01: "why we start not from beginning", the
 * bottom label read more than the first point: the lines stood 0.5% of the span inside the values)
 */
export function chartLevels(values: number[], n = 3): number[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return [max];
  const k = Math.max(2, n);
  return Array.from({ length: k }, (_, i) => (i === k - 1 ? min : max - ((max - min) * i) / (k - 1)));
}

/**
 * The value lines a chart draws (owner 2026-12-03: "here we can add also values in a middle"): five, the quarters between
 * the highest and the lowest, while their labels all differ; three when the rounding of `label` would repeat one
 */
export function chartLevelsShown(values: number[], label: (v: number) => string): number[] {
  const five = chartLevels(values, 5);
  const texts = five.map(label);
  return texts.every((s, i) => texts.indexOf(s) === i) ? five : chartLevels(values, 3);
}

/** the index of the value of a sorted list nearest to `v` (the lower one on a tie) */
export function nearestIndex(sorted: readonly number[], v: number): number {
  let lo = 0;
  let hi = sorted.length - 1;
  if (hi < 0) return -1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]! < v) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && v - sorted[lo - 1]! <= sorted[lo]! - v ? lo - 1 : lo;
}

/**
 * The x grid of a chart: the points under its inner vertical lines, each date centred under its line (owner 2026-12-03:
 * "we should see line in a mid on top of label and label should represent it, left border we dont care, but right would
 * be today latest date border"; then "we should have see beginning date on the left": the first day starts at the plot's
 * left edge, the last day ends at its right edge). The lines cut the plot into equal sections about as far apart as the
 * value lines (owner 2026-12-01), never so close that two dates touch: a section is at least one and a half dates and
 * `gap` wide, so the first and the last line's dates also clear the edge dates. Every line has its date: a
 * line whose date would not fit is not drawn. None when the plot is too narrow. On a time axis (owner 2026-12-07: "x axis
 * by date") the items stand at `at` pixels from the plot's left edge, oldest first and uneven: each line goes to the item
 * nearest to its section. `labelWidth`: the width of one date
 */
export function columnsAt(at: readonly number[], plotWidth: number, rowGap: number, labelWidth = 70, gap = 12): number[] {
  const count = at.length;
  if (count < 3 || plotWidth <= 0 || rowGap <= 0) return [];
  const n = Math.min(Math.max(1, Math.round(plotWidth / rowGap)), Math.floor(plotWidth / (1.5 * labelWidth + gap)), count - 1);
  const out: number[] = [];
  let free = labelWidth + gap;
  for (let k = 1; k < n; k++) {
    const i = nearestIndex(at, (k / n) * plotWidth);
    const x = at[i]!;
    if (out[out.length - 1] === i || x - labelWidth / 2 < free || x + labelWidth / 2 + gap > plotWidth - labelWidth) continue;
    out.push(i);
    free = x + labelWidth / 2 + gap;
  }
  return out;
}

/**
 * `n` values at equal steps of time along a line whose points stand at `at` (0 = the first point, 1 = the last, oldest
 * first), linear between the points: the morph of LineChart blends two periods on a time axis
 */
export function resampleAt(at: readonly number[], values: readonly number[], n: number): number[] {
  if (!values.length || n < 1) return [];
  if (values.length === 1 || n === 1) return Array.from({ length: n }, () => values[0]!);
  let j = 0;
  return Array.from({ length: n }, (_, i) => {
    const f = i / (n - 1);
    while (j < at.length - 2 && at[j + 1]! < f) j++;
    const a = at[j]!;
    const b = at[j + 1]!;
    const k = b > a ? Math.max(0, Math.min(1, (f - a) / (b - a))) : 0;
    return values[j]! + (values[j + 1]! - values[j]!) * k;
  });
}

/**
 * `n` evenly spaced values along a line (linear between its points), so two lines of different lengths can be blended
 * point by point: the chart morphs from one period to the next (owner 2026-11-24: "smoother than a strict change")
 */
export function resample(values: number[], n: number): number[] {
  if (!values.length || n < 1) return [];
  if (values.length === 1 || n === 1) return Array.from({ length: n }, () => values[0]!);
  return Array.from({ length: n }, (_, i) => {
    const at = (i / (n - 1)) * (values.length - 1);
    const lo = Math.floor(at);
    const hi = Math.min(values.length - 1, lo + 1);
    return values[lo]! + (values[hi]! - values[lo]!) * (at - lo);
  });
}
