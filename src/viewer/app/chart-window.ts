/// <reference lib="esnext" />
// Which items of the whole series a balance chart draws (plan accounts-candles-plan, phase 4, owner 2026-12-07): the
// chosen period, or the span a zoom or a pan left, kept inside the limits of the view. The line has no floor: a zoom out
// stops only at the whole series. A candle never gets narrower than MIN_CANDLE_PX: the window holds at most the candles
// that fit, the newest ones first, and the rest is reached by panning (owner: "we can either move the chart left/right to
// see more if needed, or manually change from W to M"). Pure; ui/LineChart.tsx and ui/CandleChart.tsx draw what this gives
import { clampWin, datesOfWin, fitNewest, sameWin, winOfDates, winSize, type Dated, type Span, type Win } from '../../shared/viewport';
import { candlesThatFit, type ChartFrame } from './chart-frame';

/** the fewest items a zoom in leaves: 10 points of the line, 5 candles */
export const LINE_MIN = 10;
export const CANDLE_MIN = 5;

/** the window drawn: the period (`home`) until a zoom or a pan, then the span of dates it left, kept inside the limits */
export function shownWin(items: readonly Dated[], home: Win, span: Span | null, min: number, max: number): Win {
  return span ? clampWin(winOfDates(items, span), items.length, min, max) : home;
}

/** what a chart keeps of a new window: its dates, or null when it is the period again (the reset is then off) */
export const spanOf = (items: readonly Dated[], win: Win | null, home: Win): Span | null => (!win || sameWin(win, home) ? null : datesOfWin(items, win));

/** the line's window: the period from its first point (`from`, its base close) to the last point; no floor */
export function lineWindow(items: readonly Dated[], from: number, span: Span | null): { home: Win; win: Win } {
  const home = { from: Math.max(0, Math.min(from, items.length - 1)), to: items.length - 1 };
  return { home, win: shownWin(items, home, span, LINE_MIN, items.length) };
}

export interface CandleWindow {
  /** the chosen period: from its first candle (`from`), at most the newest that fit */
  home: Win;
  win: Win;
  /** the candles that fit at the floor: the widest a zoom out goes */
  max: number;
  /** the frame of the window drawn */
  frame: ChartFrame;
  /** more candles than fit and the window as wide as the floor allows: the hint names a longer interval */
  atFloor: boolean;
}

/**
 * The candles' window. How many fit depends on the plot's width, which depends on the value labels of the candles shown:
 * the window is fitted to the frame of what it shows, at most three times (a narrower window has shorter or equal labels,
 * so it settles at once in practice). `frameOf`: the frame of a window (app/chart-frame.ts chartFrame of its candles);
 * `fit`: how many of the newest candles fit on a plot that wide (`fitByTime` on a time axis)
 */
export function candleWindow(items: readonly Dated[], from: number, span: Span | null, frameOf: (win: Win) => ChartFrame, fit: (w: number) => number = candlesThatFit): CandleWindow {
  const count = items.length;
  const start = Math.max(0, Math.min(from, count - 1));
  const place = (max: number) => {
    const home = fitNewest(count, max, start);
    return { home, win: shownWin(items, home, span, CANDLE_MIN, max) };
  };
  let max = count;
  let { home, win } = place(max);
  let frame = frameOf(win);
  for (let k = 0; k < 3; k++) {
    max = Math.max(1, Math.min(count, fit(frame.w)));
    if (winSize(win) <= max) break;
    ({ home, win } = place(max));
    frame = frameOf(win);
  }
  ({ home } = place(max));
  return { home, win, max, frame, atFloor: count > max && winSize(win) >= max };
}

/**
 * The newest candles that fit on a time axis (owner 2026-12-07: "x axis by date"): a plot `w` px wide holds w / 4 buckets
 * at the floor of MIN_CANDLE_PX, so the candles of the last that many buckets of time fit; a bucket with no closes takes
 * its room too. `starts` and `ends`: the first day of every candle's bucket and of the next one (day numbers), oldest first
 */
export function fitByTime(starts: readonly number[], ends: readonly number[], bucketDays: number): (w: number) => number {
  return (w) => {
    const end = ends[ends.length - 1];
    if (end === undefined) return 1;
    const from = end - candlesThatFit(w) * bucketDays;
    return Math.max(1, starts.filter((s) => s >= from - 0.5).length);
  };
}
