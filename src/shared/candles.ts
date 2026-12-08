/// <reference lib="esnext" />
// OHLC candles of a balance line and the unit price that takes money in and out away (plan accounts-candles-plan, owner
// 2026-12-07: "open of a candle = the previous bucket's close", Return by default, a day has one value so D stays a
// line). Pure and framework-free: ISO dates only, UTC arithmetic of dates.ts, no time zones. Phase 1 of the plan: no UI
import { addDays } from './dates';
import type { Point } from './history';

export type Interval = 'D' | 'W' | 'M' | 'Q' | 'Y';
/** shortest first; the order `shownInterval` walks */
export const CANDLE_INTERVALS: readonly Interval[] = ['D', 'W', 'M', 'Q', 'Y'];

/** a dated amount, minus = out; the same shape as `Flow` of viewer/app/pnl.ts (shared never imports the viewer) */
export interface DatedFlow { date: string; net: number }

/** `from`/`date` = first and last close inside the bucket; high and low are over the open and the closes, not intraday */
export interface Candle {
  key: string; from: string; date: string;
  open: number; high: number; low: number; close: number;
  /** closes inside the bucket */
  n: number;
  /** the bucket is not over yet: drawn dashed, recomputed on every data update */
  live: boolean;
}

/** a source's own points; the id names it in a disabled hint */
export interface CandleSource { id: string; points: readonly Point[] }
export type SupportReason = 'day' | 'sparse' | 'short';
export interface Support { ok: boolean; reason: SupportReason | null; source?: string }

const monday = (iso: string): string => addDays(iso, -((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7));

/** the first day of the bucket a date falls in: ISO week = its Monday, M, Q and Y = calendar; D = the day itself */
export function bucketKey(date: string, interval: Interval): string {
  if (interval === 'D') return date;
  if (interval === 'W') return monday(date);
  const y = date.slice(0, 4);
  const m = Number(date.slice(5, 7));
  if (interval === 'Y') return `${y}-01-01`;
  const first = interval === 'Q' ? Math.floor((m - 1) / 3) * 3 + 1 : m;
  return `${y}-${String(first).padStart(2, '0')}-01`;
}

/** the last day a bucket can get a close: Friday for W (weekend points still fall in their week), calendar end otherwise */
export function bucketEnd(key: string, interval: Interval): string {
  if (interval === 'D') return key;
  if (interval === 'W') return addDays(key, 4);
  const [y, m] = key.split('-').map(Number) as [number, number];
  const months = interval === 'M' ? 1 : interval === 'Q' ? 3 : 12;
  return new Date(Date.UTC(y, m - 1 + months, 0)).toISOString().slice(0, 10);
}

/** the first day of the next bucket: where a bucket ends on a time axis (a week runs Monday to Monday there) */
export function bucketNext(key: string, interval: Interval): string {
  if (interval === 'D') return addDays(key, 1);
  if (interval === 'W') return addDays(key, 7);
  return addDays(bucketEnd(key, interval), 1);
}

/** the usual length of a bucket in days: the width of a candle's slot on a time axis */
export const INTERVAL_DAYS: Readonly<Record<Interval, number>> = { D: 1, W: 7, M: 365.25 / 12, Q: 365.25 / 4, Y: 365.25 };

/** a leading point worth 0 (`withZeroStart`, `adpSeries`) is not a close: kept, the first candle would open at 0 */
function dropZeroStart<T extends { value: number }>(points: readonly T[]): T[] {
  let i = 0;
  while (i < points.length && points[i]!.value === 0) i++;
  return points.slice(i);
}

/**
 * Candles of a line, oldest first. Open = the previous bucket's close (a week runs Friday close -> Friday close, candles
 * join without gaps, the rule of WTD, MTD, QTD, YTD); the very first bucket opens at its first close. A bucket with no
 * point gives no candle; one with a single point has a body from the previous close and no wick beyond it. D gives [],
 * a day has one value. `today`: a bucket whose last day is not before it is live
 */
export function toCandles(points: readonly Point[], interval: Interval, today: string): Candle[] {
  if (interval === 'D') return [];
  const out: Candle[] = [];
  let cur: { key: string; list: Point[] } | null = null;
  const groups: Array<{ key: string; list: Point[] }> = [];
  for (const p of dropZeroStart(points)) {
    const key = bucketKey(p.date, interval);
    if (!cur || cur.key !== key) { cur = { key, list: [] }; groups.push(cur); }
    cur.list.push(p);
  }
  let prev: number | null = null;
  for (const g of groups) {
    const values = g.list.map((p) => p.value);
    const open: number = prev ?? values[0]!;
    const close = values[values.length - 1]!;
    out.push({
      key: g.key, from: g.list[0]!.date, date: g.list[g.list.length - 1]!.date,
      open, high: Math.max(open, ...values), low: Math.min(open, ...values), close,
      n: values.length, live: today <= bucketEnd(g.key, interval),
    });
    prev = close;
  }
  return out;
}

/**
 * Money in or out of ONE source moved to that source's first own point on or after its date (a Saturday deposit lands on
 * Monday's close, a mid-month 401k contribution on the next 401k point): a carried 401k value would else dip on the day
 * of the contribution and jump back at the month end. Flows before the first point are dropped (the opening value is the
 * start, not a gain) and so are flows after the last point (no close to carry them yet). `points` oldest first
 */
export function alignFlows(points: readonly Point[], flows: readonly DatedFlow[]): DatedFlow[] {
  const own = dropZeroStart(points);
  const out: DatedFlow[] = [];
  if (own.length === 0) return out;
  const first = own[0]!.date;
  for (const f of flows) {
    if (f.date < first) continue;
    const at = own.find((p) => p.date >= f.date);
    if (at) out.push({ date: at.date, net: f.net });
  }
  return out;
}

/**
 * A unit price like a fund NAV: starts at 100 on the first point, chained from the return of each step with the money in
 * and out taken out, `r = (V[i] - V[i-1] - F) / V[i-1]` where F = the flows dated in (date[i-1], date[i]] (0 when
 * V[i-1] <= 0). Time-weighted; the P&L lines stay Modified Dietz. `flows` must be aligned per source already
 * (`alignFlows`); a transfer between two shown sources is -X and +X and cancels. Kept unrounded, shown with 2 decimals.
 * With no flows U[i] / U[0] = V[i] / V[0]
 */
export function unitSeries(points: readonly Point[], flows: readonly DatedFlow[]): Point[] {
  const own = dropZeroStart(points);
  const out: Point[] = [];
  let u = 100;
  own.forEach((p, i) => {
    if (i > 0) {
      const prev = own[i - 1]!;
      let f = 0;
      for (const x of flows) if (x.date > prev.date && x.date <= p.date) f += x.net;
      const r = prev.value > 0 ? (p.value - prev.value - f) / prev.value : 0;
      u *= 1 + r;
    }
    out.push({ date: p.date, value: u });
  });
  return out;
}

const RECENT_BUCKETS = 8;
const SUPPORT_SHARE = 0.75;

/**
 * Is an interval honest for the scope (data-driven, so it unlocks by itself as data grows). Takes the last 8 complete
 * buckets (not the live one, not the first of the scope; all of them when fewer); supported when for EVERY source at
 * least 75% of them hold 2 or more of that source's own points and the scope has at least 2 candles. Why every source: a
 * carried 401k value is flat between its points, so the high and low of a sum would silently be Fidelity's alone.
 * Reasons: `day` (D), `short` (under 2 candles), `sparse` (`source` = the first source that fails)
 */
export function candleSupport(sources: readonly CandleSource[], interval: Interval, today: string): Support {
  if (interval === 'D') return { ok: false, reason: 'day' };
  const counts = sources.map((s) => {
    const m = new Map<string, number>();
    for (const p of dropZeroStart(s.points)) { const k = bucketKey(p.date, interval); m.set(k, (m.get(k) ?? 0) + 1); }
    return m;
  });
  const keys = Array.from(new Set(counts.flatMap((m) => Array.from(m.keys())))).sort();
  if (keys.length < 2) return { ok: false, reason: 'short' };
  const complete = keys.slice(1).filter((k) => today > bucketEnd(k, interval)).slice(-RECENT_BUCKETS);
  for (let i = 0; i < sources.length; i++) {
    const dense = complete.filter((k) => (counts[i]!.get(k) ?? 0) >= 2).length;
    if (dense < complete.length * SUPPORT_SHARE) return { ok: false, reason: 'sparse', source: sources[i]!.id };
  }
  return { ok: true, reason: null };
}

/** the interval to draw: the chosen one when supported, else the nearest longer supported one (as `shownPeriod`); null when none */
export function shownInterval(chosen: Interval, supported: readonly Interval[]): Interval | null {
  const from = CANDLE_INTERVALS.indexOf(chosen);
  return CANDLE_INTERVALS.slice(from).find((i) => supported.indexOf(i) >= 0) ?? null;
}
