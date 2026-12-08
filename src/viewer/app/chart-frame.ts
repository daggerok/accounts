/// <reference lib="esnext" />
import { chartLevelsShown, columnsAt, nearestIndex, valueRange } from '../../shared/history';
import type { Win } from '../../shared/viewport';

export interface ChartPad { l: number; r: number; t: number; b: number }

export interface ChartFrame {
  /** the value range of the plot, 5% of the span over the highest and under the lowest value (valueRange) */
  min: number;
  max: number;
  /** the value lines, top to bottom (chartLevelsShown) */
  levels: number[];
  pad: ChartPad;
  /** the plot's width and height inside the pad */
  w: number;
  h: number;
  /** the y of a value */
  y: (v: number) => number;
  /** the items under the inner vertical lines, each with its date centred under it (columnsAt) */
  columns: number[];
}

/**
 * The frame every chart of the app draws in (ui/ChartGrid.tsx, ui/LineChart.tsx): the value lines and the date columns
 * of the series, and the pad around the plot. The value labels end at the right edge of the box, where the card's other
 * numbers end (owner 2026-11-27: the gap to the card's side was wider than everywhere else): their column is as wide as
 * the longest label (11 px digits are about 6.4 px each) plus 8 px to the plot. The x grid: inner lines about as far apart
 * as the value lines, never so close that two dates (as wide as `lastDate`, the series' last date as shown) touch.
 * `values` are the values the y scale fits, `at` where the items shown stand along x as shares of the plot (0 = its left
 * edge, 1 = its right; `timeShares`, `bucketShares`): the date lines go to the items nearest to equal sections
 */
export function chartFrame({ values, at, width, height, label, lastDate }: { values: number[]; at: readonly number[]; width: number; height: number; label: (v: number) => string; lastDate: string }): ChartFrame {
  const { min, max } = valueRange(values);
  const levels = chartLevelsShown(values, label);
  const labels = Math.ceil(Math.max(...levels.map((v) => label(v).length)) * 6.4);
  const pad = { l: 4, r: labels + 8, t: 10, b: 24 };
  const w = width - pad.l - pad.r;
  const h = height - pad.t - pad.b;
  const y = (v: number) => pad.t + (1 - (v - min) / (max - min)) * h;
  const rowGap = levels.length > 1 ? y(levels[1]!) - y(levels[0]!) : h / 2;
  const dateWidth = Math.ceil(lastDate.length * 6.4);
  return { min, max, levels, pad, w, h, y, columns: columnsAt(at.map((f) => f * w), w, rowGap, dateWidth) };
}

/**
 * A candle body takes this share of its slot, whatever the interval (owner 2026-12-07: "why not to use wider candles so
 * spaces in between candles will be smaller ... candle near to other candle ... not matter timeframe"): no upper limit,
 * three yearly candles on a wide chart are wide too
 */
export const CANDLE_BODY_SHARE = 0.8;
/**
 * The narrowest a candle gets (owner 2026-12-07: "at some point if candle bodies are too thin we simply should stop
 * making them thinner"): a 3 px body and a 1 px gap. Zooming out stops there; the rest of the series is reached by panning
 */
export const MIN_CANDLE_PX = 4;
/** how many candles fit on a plot `w` pixels wide at the floor of MIN_CANDLE_PX */
export const candlesThatFit = (w: number): number => Math.max(1, Math.floor(w / MIN_CANDLE_PX));
/** where the items of a chart stand along a time axis: the shared part of `timeSlots` (candles) and `timePlaces` (the line) */
export interface Placing {
  /** the x of an item, by its index in the whole series */
  x: (i: number) => number;
  /** the item under a pointer `px` pixels from the box's left edge, kept inside the items shown */
  at: (px: number) => number;
  /** the day number (shared/dates.ts dayNumber) of every item of the whole series: zoom and pan move by time */
  days: readonly number[];
  /** the days one pixel spans now: a drag of `px` pixels moves the window by px * perPx days (ui/useChartWindow.ts) */
  perPx: number;
  /** the day under a pointer `px` pixels from the box's left edge: the anchor of a zoom */
  dayAt: (px: number) => number;
}

export interface Slots extends Placing {
  /** the width of one bucket's slot */
  slot: number;
  /** the body width of a candle: CANDLE_BODY_SHARE of the slot, at least 1 px; at the floor (a 4 px slot) 3 px */
  body: number;
}

/** the body of a candle in a slot `slot` px wide: CANDLE_BODY_SHARE of it, at least 1 px, 3 px at the 4 px floor */
export function bodyOf(slot: number): number {
  const share = Math.floor(slot * CANDLE_BODY_SHARE);
  return slot >= MIN_CANDLE_PX ? Math.max(MIN_CANDLE_PX - 1, share) : Math.max(1, share);
}

/** the item of a window whose day is nearest to `day` */
function nearestIn(days: readonly number[], win: Win, day: number): number {
  return win.from + Math.max(0, nearestIndex(days.slice(win.from, win.to + 1), day));
}

/**
 * The x mapping of the line on a time axis (ui/LineChart.tsx, owner 2026-12-07: "x axis by date"): the first point shown
 * at the plot's left edge, the last at its right, every point at its date between them, so a month with two values and a
 * month with twenty take the same width. The pointer picks the point nearest in time. `days`: the day number of every
 * point of the whole series, `win`: the points shown
 */
export function timePlaces(days: readonly number[], win: Win, frame: Pick<ChartFrame, 'pad' | 'w'>): Placing {
  const t0 = days[win.from] ?? 0;
  const span = Math.max(1, (days[win.to] ?? t0) - t0);
  const perPx = span / Math.max(1, frame.w);
  const dayAt = (px: number) => t0 + (px - frame.pad.l) * perPx;
  return {
    days,
    perPx,
    dayAt,
    x: (i) => frame.pad.l + ((days[i]! - t0) / span) * frame.w,
    at: (px) => nearestIn(days, win, dayAt(px)),
  };
}

/**
 * The x mapping of candles on a time axis (ui/CandleChart.tsx): each candle in the middle of its bucket's own stretch of
 * time (`starts` to `ends`, the first day of its bucket and of the next one, as day numbers), the plot from the first
 * shown bucket's first day to the last one's end, so a bucket with no closes is an empty slot. The slot is the usual
 * length of a bucket (`bucketDays`, shared/candles.ts INTERVAL_DAYS); the pointer picks the candle whose bucket it is
 * over, else the nearest one
 */
export function timeSlots(starts: readonly number[], ends: readonly number[], win: Win, frame: Pick<ChartFrame, 'pad' | 'w'>, bucketDays: number): Slots {
  const t0 = starts[win.from] ?? 0;
  const span = Math.max(1, (ends[win.to] ?? t0 + 1) - t0);
  const perPx = span / Math.max(1, frame.w);
  const mids = starts.map((s, i) => (s + ends[i]!) / 2);
  const slot = (bucketDays / span) * frame.w;
  const dayAt = (px: number) => t0 + (px - frame.pad.l) * perPx;
  return {
    slot,
    body: bodyOf(slot),
    days: mids,
    perPx,
    dayAt,
    x: (i) => frame.pad.l + ((mids[i]! - t0) / span) * frame.w,
    at: (px) => nearestIn(mids, win, dayAt(px)),
  };
}

/** where the points shown stand along the line's time axis, as shares of the plot (chartFrame's `at`) */
export function timeShares(days: readonly number[], win: Win): number[] {
  const t0 = days[win.from] ?? 0;
  const span = Math.max(1, (days[win.to] ?? t0) - t0);
  return days.slice(win.from, win.to + 1).map((d) => (d - t0) / span);
}

/** where the candles shown stand along their time axis, each in the middle of its bucket (chartFrame's `at`) */
export function bucketShares(starts: readonly number[], ends: readonly number[], win: Win): number[] {
  const t0 = starts[win.from] ?? 0;
  const span = Math.max(1, (ends[win.to] ?? t0 + 1) - t0);
  return starts.slice(win.from, win.to + 1).map((s, k) => ((s + ends[win.from + k]!) / 2 - t0) / span);
}
