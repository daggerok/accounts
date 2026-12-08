/// <reference lib="esnext" />
// The window of a chart that zooms and pans (plan accounts-candles-plan, phase 4, owner 2026-12-07): which items of the
// whole series are drawn, zoomed and panned by time (owner 2026-12-07: "x axis by date"). Pure and framework-free; the
// gestures (ui/useChartWindow.ts) and both charts (LineChart, CandleChart) only call these. A window is two item indexes,
// both shown; the chart state keeps it as dates instead (`Span`), so Line <-> Candles and an interval change keep the
// same stretch of time
import { nearestIndex } from './history';

/** the items shown: `from` to `to`, both included, indexes into the whole series */
export interface Win { from: number; to: number }
/** a window as dates: the first and the last day shown */
export interface Span { from: string; to: string }
/** an item placed in time: a point has one date, a candle runs from its first close (`from`) to its last (`date`) */
export interface Dated { date: string; from?: string }

/** how many items a window shows */
export const winSize = (w: Win): number => w.to - w.from + 1;

export const sameWin = (a: Win, b: Win): boolean => a.from === b.from && a.to === b.to;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/**
 * A window kept inside the series: never past the first or the last item, at least `min` items (or all there are) and
 * at most `max`. A window too wide loses items on the left (the newest stay), one too narrow grows to the right; one
 * past an end slides back inside with its width kept
 */
export function clampWin(win: Win, count: number, min: number, max: number): Win {
  if (count <= 0) return { from: 0, to: -1 };
  const hi = clamp(max, 1, count);
  const lo = clamp(min, 1, hi);
  let from = Math.round(win.from);
  const to = Math.max(from, Math.round(win.to));
  let size = to - from + 1;
  if (size > hi) { from = to - hi + 1; size = hi; }
  if (size < lo) size = lo;
  from = clamp(from, 0, count - size);
  return { from, to: from + size - 1 };
}

/**
 * The items between two days (`a` to `b`, day numbers): from the first item on or after `a` to the last on or before
 * `b`; a stretch between two items gives the item nearest to its middle. `days`: the day of every item, oldest first
 */
export function winOfDays(days: readonly number[], a: number, b: number): Win {
  const n = days.length;
  if (!n) return { from: 0, to: -1 };
  let from = days.findIndex((d) => d >= a);
  let to = -1;
  for (let i = n - 1; i >= 0; i--) { if (days[i]! <= b) { to = i; break; } }
  if (from < 0 || to < 0 || to < from) {
    const mid = (a + b) / 2;
    let best = 0;
    days.forEach((d, i) => { if (Math.abs(d - mid) < Math.abs(days[best]! - mid)) best = i; });
    from = best;
    to = best;
  }
  return { from, to };
}

/**
 * The window zoomed by `factor` (under 1 = in, a shorter stretch of time; over 1 = out) around the day `anchor` (the day
 * under the pointer, it keeps its place on the screen), on a time axis (owner 2026-12-07: "x axis by date"): the stretch
 * of days scales, the items in it are shown. Never fewer than `min` items (or than the window has when it has fewer:
 * 1M of M candles shows 2), never more than `max` (the candles that fit at the floor of MIN_CANDLE_PX; the whole series
 * for the line), never past the series. A factor too small to change the items shown gives the window back as it is
 * (the caller adds the next steps of a gesture to it). `days`: the day of every item, oldest first
 */
export function zoomDays(days: readonly number[], win: Win, anchor: number, factor: number, min: number, max: number): Win {
  const count = days.length;
  if (!count || win.to < win.from) return win;
  const first = days[0]!;
  const last = days[count - 1]!;
  const t0 = days[win.from]!;
  const t1 = days[win.to]!;
  const at = clamp(anchor, t0, t1);
  const span = Math.max(1, t1 - t0) * factor;
  const share = t1 > t0 ? (at - t0) / (t1 - t0) : 1;
  let a = at - share * span;
  let b = a + span;
  if (b > last) { a -= b - last; b = last; }
  if (a < first) { b += first - a; a = first; }
  const hi = clamp(Math.min(max, count), 1, count);
  const lo = Math.min(min, winSize(win), hi);
  const next = clampWin(winOfDays(days, a, Math.min(b, last)), count, lo, Math.max(hi, lo));
  // zooming in never grows the window, zooming out never shrinks it (a rounding of the stretch to whole items)
  if (factor < 1 && winSize(next) > winSize(win)) return win;
  if (factor > 1 && winSize(next) < winSize(win)) return win;
  return sameWin(next, win) ? win : next;
}

/** the newest items that fit: the last `max` of `count`, starting no earlier than `from` (the period's first item) */
export function fitNewest(count: number, max: number, from = 0): Win {
  if (count <= 0) return { from: 0, to: -1 };
  return { from: clamp(Math.max(from, count - Math.max(1, max)), 0, count - 1), to: count - 1 };
}

/**
 * The window moved by `delta` days (plus = to newer items) on a time axis, its stretch of days kept (each end goes to the
 * item nearest its new day), stopped at both ends of the series (there it keeps its item count). `days`: the day of every item, oldest first
 */
export function panDays(days: readonly number[], win: Win, delta: number): Win {
  const count = days.length;
  if (!count || win.to < win.from) return win;
  const first = days[0]!;
  const last = days[count - 1]!;
  const t0 = days[win.from]!;
  const t1 = days[win.to]!;
  if (delta > 0 && t1 + delta >= last) return { from: Math.max(0, count - winSize(win)), to: count - 1 };
  if (delta < 0 && t0 + delta <= first) return { from: 0, to: Math.min(count, winSize(win)) - 1 };
  // each end snaps to the item nearest its new day: a drag of a fraction of a day changes nothing, the count stays steady
  const from = nearestIndex(days, t0 + delta);
  const next = { from, to: Math.max(from, nearestIndex(days, t1 + delta)) };
  return sameWin(next, win) ? win : next;
}

const startOf = (d: Dated): string => d.from ?? d.date;

/**
 * The items of a span of dates: from the first item that ends on or after its first day to the last that starts on or
 * before its last day (a candle half inside counts). A span between two items gives the nearest one
 */
export function winOfDates(items: readonly Dated[], span: Span): Win {
  const n = items.length;
  if (!n) return { from: 0, to: -1 };
  let from = items.findIndex((d) => d.date >= span.from);
  if (from < 0) from = n - 1;
  let to = -1;
  for (let i = n - 1; i >= 0; i--) { if (startOf(items[i]!) <= span.to) { to = i; break; } }
  if (to < 0) to = 0;
  if (to < from) to = from;
  return { from, to };
}

/** the dates of a window: the first day of its first item and the last of its last */
export function datesOfWin(items: readonly Dated[], win: Win): Span {
  return { from: startOf(items[win.from]!), to: items[win.to]!.date };
}
