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
