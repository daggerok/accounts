/// <reference types="bun" />
/// <reference lib="esnext" />
// The window of a balance chart (plan accounts-candles-plan, phase 4): the period until a zoom, the floor of the candles,
// the newest that fit first. Expected values worked by hand; made-up dates
import { expect, test } from 'bun:test';
import { addDays } from '../../shared/dates';
import { winSize, type Win } from '../../shared/viewport';
import type { ChartFrame } from './chart-frame';
import { candleWindow, fitByTime, lineWindow, spanOf } from './chart-window';

/** `n` weekly candles from Mon 2017-01-02: each from its Monday to its Friday */
const weeks = (n: number) => Array.from({ length: n }, (_, i) => ({ from: addDays('2017-01-02', 7 * i), date: addDays('2017-01-06', 7 * i) }));
/** `n` daily points from 2026-01-01 */
const days = (n: number) => Array.from({ length: n }, (_, i) => ({ date: addDays('2026-01-01', i) }));
/** a frame whose plot is `w` pixels wide; nothing else of it is read */
const plot = (w: number) => ({ w } as ChartFrame);

test('candles: All of 520 W candles on a 288 px plot shows the newest 72 (4 px each) and says it is at the floor', () => {
  const items = weeks(520);
  const c = candleWindow(items, 0, null, () => plot(288));
  expect(c.max).toBe(72);
  expect(c.home).toEqual({ from: 448, to: 519 });
  expect(c.win).toEqual(c.home);
  expect(c.atFloor).toBe(true);
});

test('candles: a period that fits starts at its first candle; a zoom keeps its dates; a zoom out to every date stops at the floor', () => {
  const items = weeks(520);
  const year = candleWindow(items, 468, null, () => plot(288));
  expect(year.win).toEqual({ from: 468, to: 519 });
  expect(year.atFloor).toBe(false);
  const zoomed = candleWindow(items, 468, { from: items[100]!.from, to: items[119]!.date }, () => plot(288));
  expect(zoomed.win).toEqual({ from: 100, to: 119 });
  expect(zoomed.home).toEqual({ from: 468, to: 519 });
  // every date of the series asked: the newest 72, the rest by panning
  const all = candleWindow(items, 468, { from: items[0]!.from, to: items[519]!.date }, () => plot(288));
  expect(all.win).toEqual({ from: 448, to: 519 });
  expect(all.atFloor).toBe(true);
  // the window panned to the oldest 72: still at the floor
  const old = candleWindow(items, 468, { from: items[0]!.from, to: items[71]!.date }, () => plot(288));
  expect(old.win).toEqual({ from: 0, to: 71 });
  expect(old.atFloor).toBe(true);
});

test('candles: the plot narrows when the labels of what is shown widen: the window settles on what fits that plot', () => {
  // 520 shown: 400 px (100 fit); 100 shown: 288 px (72 fit); 72 shown: 288 px
  const c = candleWindow(weeks(520), 0, null, (w: Win) => plot(winSize(w) > 100 ? 400 : 288));
  expect(c.max).toBe(72);
  expect(c.win).toEqual({ from: 448, to: 519 });
});

test('candles: fewer than fit: all of them, never at the floor', () => {
  const c = candleWindow(weeks(12), 0, null, () => plot(288));
  expect(c.max).toBe(12);
  expect(c.win).toEqual({ from: 0, to: 11 });
  expect(c.atFloor).toBe(false);
});

test('line: the period from its base point, a zoom at least 10 points, a zoom out to the whole series', () => {
  const items = days(30);
  expect(lineWindow(items, 20, null)).toEqual({ home: { from: 20, to: 29 }, win: { from: 20, to: 29 } });
  // 5 days asked: 10 points, slid back inside the series
  expect(lineWindow(items, 20, { from: items[25]!.date, to: items[29]!.date }).win).toEqual({ from: 20, to: 29 });
  expect(lineWindow(items, 20, { from: items[0]!.date, to: items[29]!.date }).win).toEqual({ from: 0, to: 29 });
});

test('spanOf: the period again is null (the reset is off), anything else its dates', () => {
  const items = days(30);
  const home = { from: 20, to: 29 };
  expect(spanOf(items, { from: 20, to: 29 }, home)).toBeNull();
  expect(spanOf(items, null, home)).toBeNull();
  expect(spanOf(items, { from: 0, to: 29 }, home)).toEqual({ from: '2026-01-01', to: '2026-01-30' });
});

test('fitByTime: a plot holds w / 4 buckets of time; the candles in the newest that many fit, an empty week takes its room', () => {
  // weekly buckets 0-7, 7-14, then a gap of two weeks, then 28-35 and 35-42 (day numbers)
  const starts = [0, 7, 28, 35];
  const ends = [7, 14, 35, 42];
  const fit = fitByTime(starts, ends, 7);
  // 16 px = 4 buckets = 28 days back from day 42: from day 14, the last two candles
  expect(fit(16)).toBe(2);
  // 24 px = 6 buckets = from day 0: all four
  expect(fit(24)).toBe(4);
  expect(fit(2)).toBe(1);
  expect(fitByTime([], [], 7)(400)).toBe(1);
});
