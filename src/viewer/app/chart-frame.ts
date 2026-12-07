/// <reference lib="esnext" />
import { chartColumns, chartLevelsShown, valueRange } from '../../shared/history';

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
  /** the items under the inner vertical lines, each with its date centred under it (chartColumns) */
  columns: number[];
}

/**
 * The frame every chart of the app draws in (ui/ChartGrid.tsx, ui/LineChart.tsx): the value lines and the date columns
 * of the series, and the pad around the plot. The value labels end at the right edge of the box, where the card's other
 * numbers end (owner 2026-11-27: the gap to the card's side was wider than everywhere else): their column is as wide as
 * the longest label (11 px digits are about 6.4 px each) plus 8 px to the plot. The x grid: inner lines about as far apart
 * as the value lines, never so close that two dates (as wide as `lastDate`, the series' last date as shown) touch.
 * `values` are the values the y scale fits, `count` the items along x
 */
export function chartFrame({ values, count, width, height, label, lastDate }: { values: number[]; count: number; width: number; height: number; label: (v: number) => string; lastDate: string }): ChartFrame {
  const { min, max } = valueRange(values);
  const levels = chartLevelsShown(values, label);
  const labels = Math.ceil(Math.max(...levels.map((v) => label(v).length)) * 6.4);
  const pad = { l: 4, r: labels + 8, t: 10, b: 24 };
  const w = width - pad.l - pad.r;
  const h = height - pad.t - pad.b;
  const y = (v: number) => pad.t + (1 - (v - min) / (max - min)) * h;
  const rowGap = levels.length > 1 ? y(levels[1]!) - y(levels[0]!) : h / 2;
  const dateWidth = Math.ceil(lastDate.length * 6.4);
  return { min, max, levels, pad, w, h, y, columns: chartColumns(count, w, rowGap, dateWidth) };
}

/** the widest a candle body gets, so three yearly candles on a wide chart do not turn into blocks */
export const MAX_CANDLE_BODY = 32;
/**
 * The narrowest a candle gets (owner 2026-12-07: "at some point if candle bodies are too thin we simply should stop
 * making them thinner"): a 3 px body and a 1 px gap. Zooming out stops there; the rest of the series is reached by panning
 */
export const MIN_CANDLE_PX = 4;
/** how many candles fit on a plot `w` pixels wide at the floor of MIN_CANDLE_PX */
export const candlesThatFit = (w: number): number => Math.max(1, Math.floor(w / MIN_CANDLE_PX));

/** where the items of a chart stand along x: the shared part of `slots` (candles) and `places` (the line) */
export interface Placing {
  /** the x of an item, by its index in the whole series */
  x: (i: number) => number;
  /** the item under a pointer `px` pixels from the box's left edge, kept inside the items shown */
  at: (px: number) => number;
  /** the pixels from one item to the next: a drag of that far moves the window by one item (ui/useChartWindow.ts) */
  step: number;
}

export interface Slots extends Placing {
  /** the width of one item's slot */
  slot: number;
  /** the body width of a candle: 70% of the slot within 1 and MAX_CANDLE_BODY px; at the floor (a 4 px slot) 3 px */
  body: number;
}

/**
 * The x mapping of a chart whose items stand in equal slots across the plot (ui/CandleChart.tsx): item i in the slot
 * `i - from`. The chart window (shared/viewport.ts) plugs in here: `from` is the first item shown, `count` how many
 */
export function slots(count: number, frame: Pick<ChartFrame, 'pad' | 'w'>, from = 0): Slots {
  const n = Math.max(1, count);
  const slot = frame.w / n;
  const seventy = Math.floor(slot * 0.7);
  const body = Math.min(MAX_CANDLE_BODY, slot >= MIN_CANDLE_PX ? Math.max(MIN_CANDLE_PX - 1, seventy) : Math.max(1, seventy));
  return {
    slot,
    body,
    step: slot,
    x: (i) => frame.pad.l + (i - from + 0.5) * slot,
    at: (px) => from + Math.max(0, Math.min(n - 1, Math.floor((px - frame.pad.l) / slot))),
  };
}

/**
 * The x mapping of the line (ui/LineChart.tsx): the first item shown at the plot's left edge, the last at its right,
 * the rest evenly between; the pointer picks the nearest item. `from` and `count` as in `slots`
 */
export function places(count: number, frame: Pick<ChartFrame, 'pad' | 'w'>, from = 0): Placing {
  const gaps = Math.max(1, count - 1);
  const step = frame.w / gaps;
  return {
    step,
    x: (i) => frame.pad.l + ((i - from) / gaps) * frame.w,
    at: (px) => from + Math.max(0, Math.min(gaps, Math.round((px - frame.pad.l) / step))),
  };
}
