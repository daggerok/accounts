/// <reference lib="esnext" />
// The window of a chart that zooms and pans (plan accounts-candles-plan, phase 4, owner 2026-12-07): which items of the
// whole series are drawn. Pure and framework-free; the gestures (ui/useChartWindow.ts) and both charts (LineChart,
// CandleChart) only call these. A window is two item indexes, both shown; the chart state keeps it as dates instead
// (`Span`), so Line <-> Candles and an interval change keep the same stretch of time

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
 * The window zoomed by `factor` (under 1 = in, fewer items; over 1 = out) around `anchor`, an item index (it may be
 * fractional: the pointer between two items): the anchor keeps its place on the screen. It never gets narrower than
 * `min` items, or than it is when it already is (1M of M candles shows 2), never wider than `max` (the candles that fit
 * at the floor of MIN_CANDLE_PX; the whole series for the line) and never leaves the series. A factor too small to change
 * the count of items gives the window back as it is (the caller adds the next steps of a gesture to it)
 */
export function zoomAt(win: Win, anchor: number, factor: number, count: number, min: number, max: number): Win {
  const size = winSize(win);
  const hi = clamp(Math.min(max, count), 1, count);
  const lo = Math.min(min, size, hi);
  const next = clamp(Math.round(size * factor), lo, Math.max(hi, lo));
  if (next === size) return win;
  // the share of the window left of the anchor stays the same
  const at = clamp(anchor, win.from, win.to);
  const share = size > 1 ? (at - win.from) / (size - 1) : 1;
  const from = Math.round(at - share * (next - 1));
  return clampWin({ from, to: from + next - 1 }, count, lo, Math.max(hi, lo));
}

/** the newest items that fit: the last `max` of `count`, starting no earlier than `from` (the period's first item) */
export function fitNewest(count: number, max: number, from = 0): Win {
  if (count <= 0) return { from: 0, to: -1 };
  return { from: clamp(Math.max(from, count - Math.max(1, max)), 0, count - 1), to: count - 1 };
}

/** the window moved by `items` (plus = to newer items), its width kept, stopped at both ends of the series */
export function panBy(win: Win, items: number, count: number): Win {
  const size = Math.min(winSize(win), count);
  const from = clamp(win.from + Math.round(items), 0, Math.max(0, count - size));
  return { from, to: from + size - 1 };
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
