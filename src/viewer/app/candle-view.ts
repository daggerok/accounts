/// <reference lib="esnext" />
// The rules of the Line | Candles view of a balance chart (plan accounts-candles-plan, owner 2026-12-07): which intervals
// are honest for the scope, which interval and view are drawn, the candles of the chosen period in dollars or as a unit
// price, and the words of a disabled control. Pure; ui/ChartControls.tsx and ui/BalanceChart.tsx only draw what this gives
import { CANDLE_INTERVALS, alignFlows, bucketKey, candleSupport, shownInterval, toCandles, unitSeries, type Candle, type CandleSource, type DatedFlow, type Interval, type Support } from '../../shared/candles';
import type { Point } from '../../shared/history';
import { PICK_INTERVALS, type CandleMode, type ChartPick, type ChartView } from './chart-pick';
import { t } from './i18n';

/** one source of the scope: its own points, its name in a hint, and the money put in (plus) or taken out (minus) */
export interface FlowSource extends CandleSource { flows: readonly DatedFlow[] }

export interface CandleState {
  /** the support of every interval, D included (always `day`) */
  support: Record<Interval, Support>;
  /** the interval drawn: the chosen one when it can be drawn, else the nearest longer one, else the longest shorter one; null when none can */
  interval: Interval | null;
  /** the drawn interval has buckets with fewer than two closes (`sparse`): drawn anyway, its hint says so on the chart */
  thin: Support | null;
  /** the view drawn: Candles only when picked and an interval is drawn */
  view: ChartView;
  /** why Candles is off: no interval can be drawn (under two candles); the first failing interval (W) and its reason */
  off: { interval: Interval; support: Support } | null;
}

/** an interval the chart can draw: honest (`ok`), or with too few closes in some buckets (`sparse`, shown with a hint) */
export const drawable = (s: Support): boolean => s.ok || s.reason === 'sparse';

/**
 * What a balance chart shows for the owner's pick over these sources (the saved pick itself never changes). Every interval
 * pill works (owner 2026-12-07: "I should be able to click on buttons if they are here", "interval must be properly
 * working"): the picked interval is drawn whenever it gives two candles or more; when some of its buckets hold a single
 * close (`sparse`, the 401k before its daily table) it is drawn anyway and `thin` carries the reason for the chart's hint
 */
export function candleState(sources: readonly CandleSource[], pick: ChartPick, today: string): CandleState {
  const support = {} as Record<Interval, Support>;
  CANDLE_INTERVALS.forEach((i) => { support[i] = candleSupport(sources, i, today); });
  const can = PICK_INTERVALS.filter((i) => drawable(support[i]));
  // a saved Y on a history inside one year: no longer interval, so the longest shorter one is drawn
  const interval = shownInterval(pick.interval, can) ?? can[can.length - 1] ?? null;
  const first = PICK_INTERVALS.find((i) => !drawable(support[i])) ?? 'W';
  return {
    support,
    interval,
    thin: interval && !support[interval].ok ? support[interval] : null,
    view: pick.view === 'candles' && interval ? 'candles' : 'line',
    off: can.length ? null : { interval: first, support: support[first] },
  };
}

/**
 * The line the candles are made of: the balance itself, or for Return a unit price from 100 with the money in and out
 * of every source taken out, each source's flows moved to its own next point first (shared/candles.ts alignFlows)
 */
export function candleLine(line: readonly Point[], sources: readonly FlowSource[], mode: CandleMode): Point[] {
  if (mode === 'balance') return line.slice();
  const flows = sources.reduce<DatedFlow[]>((all, s) => all.concat(alignFlows(s.points, s.flows)), []);
  return unitSeries(line, flows);
}

/**
 * A value against a base in percent: the % line of a balance chart reads each point against the first point it shows
 * (owner 2026-12-08, answer 1a: "% | $" changes the line itself); null without a positive base
 */
export const changePct = (v: number, base: number): number | null => (base > 0 && Number.isFinite(v) ? (v / base - 1) * 100 : null);

/**
 * A second series drawn on the scale of the main one: both start at the main one's first value, so the second reads its own
 * change since that day. Empty when it is not the same days one to one, or either has no positive start
 */
export function onScaleOf(main: readonly Point[], other: readonly Point[]): number[] {
  const a = main[0]?.value ?? 0;
  const b = other[0]?.value ?? 0;
  if (!(a > 0) || !(b > 0) || main.length !== other.length || main.some((p, i) => p.date !== other[i]!.date)) return [];
  return other.map((p) => (p.value / b) * a);
}

/** the index of the first point on or after a date (the chosen period's first point on a line); 0 when none is */
export function firstOnOrAfter(points: readonly Point[], date: string | null | undefined): number {
  if (!date) return 0;
  const i = points.findIndex((p) => p.date >= date);
  return i < 0 ? 0 : i;
}

/**
 * Candles of a line over several sources: `n` of a candle is the smallest count of own points among the sources in its
 * bucket (a carried 401k value adds no close of its own); one source keeps the count of the line. Points before the
 * first candle (the merged line starts when every source has a value) are not counted
 */
export function withOwnCounts(candles: readonly Candle[], sources: readonly CandleSource[], interval: Interval): Candle[] {
  if (sources.length < 2 || !candles.length) return candles.slice();
  const start = candles[0]!.from;
  const counts = sources.map((s) => {
    const m = new Map<string, number>();
    s.points.forEach((p) => { if (p.date >= start && p.value !== 0) { const k = bucketKey(p.date, interval); m.set(k, (m.get(k) ?? 0) + 1); } });
    return m;
  });
  return candles.map((c) => ({ ...c, n: Math.min(...counts.map((m) => m.get(c.key) ?? 0)) }));
}

/** the candles of a line in one interval, for the chosen mode, with the counts of their own points */
export function buildCandles(line: readonly Point[], sources: readonly FlowSource[], mode: CandleMode, interval: Interval, today: string): Candle[] {
  return withOwnCounts(toCandles(candleLine(line, sources, mode), interval, today), sources, interval);
}

/**
 * The first candle of a period: the first with a close on or after its first day (`from`, null = All); a period shorter
 * than two candles (1M with M candles) reaches back to the last two, so the chart never starts on a single candle. The
 * chart gets every candle and starts its window here (app/chart-window.ts), so a zoom out shows the older ones
 */
export function periodStart(candles: readonly { date: string }[], from: string | null, least = 2): number {
  const last = Math.max(0, candles.length - least);
  if (from === null) return 0;
  const i = candles.findIndex((c) => c.date >= from);
  return i < 0 ? last : Math.min(i, last);
}

/** the change of a candle in percent of its open; null when it opens at 0 or below */
export const candleChange = (c: Pick<Candle, 'open' | 'close'>): number | null => (c.open > 0 ? ((c.close - c.open) / c.open) * 100 : null);

/**
 * How far the daily 401k table is (shared/adp/mykplan.ts daysProgress): the days answered of all since the first money,
 * and the name the 401k has as a candle source
 */
export interface DaysProgress { source: string; done: number; total: number }

/**
 * The words of a disabled interval or of a disabled Candles switch. W or M sparse because of the 401k while its daily
 * table is still being read (plan section 7: "the viewer shows the same count as the hint of a disabled W or M pill"):
 * how far the read is instead, they unlock by themselves when it is done
 */
export function supportHint(s: Support, interval: Interval, progress?: DaysProgress | null): string {
  if (s.reason === 'short' || !s.source) return t('Not enough history for candles');
  const source = s.source;
  if (progress && progress.source === source && progress.done < progress.total && (interval === 'W' || interval === 'M')) {
    return t('401k daily balances: {done} of {total} days read', { done: progress.done, total: progress.total });
  }
  if (interval === 'W') return t('{source} has fewer than two values per week', { source });
  if (interval === 'M') return t('{source} has fewer than two values per month', { source });
  if (interval === 'Q') return t('{source} has fewer than two values per quarter', { source });
  return t('{source} has fewer than two values per year', { source });
}
