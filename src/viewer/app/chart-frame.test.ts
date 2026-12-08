/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { bodyOf, bucketShares, candlesThatFit, chartFrame, timePlaces, timeShares, timeSlots } from './chart-frame';

const label = (v: number) => `$${v}`;

test('the frame of a small series: five distinct levels, the label column, the plot and the y scale', () => {
  const f = chartFrame({ values: [100, 110, 120], at: [0, 0.5, 1], width: 600, height: 220, label, lastDate: 'Jan 6' });
  // the range is 5% of the span wider on both sides: 99 to 121
  expect(f.min).toBeCloseTo(99, 10);
  expect(f.max).toBeCloseTo(121, 10);
  expect(f.levels).toEqual([120, 115, 110, 105, 100]);
  // '$120' is 4 characters: ceil(4 * 6.4) = 26 px of labels plus 8 px to the plot
  expect(f.pad).toEqual({ l: 4, r: 34, t: 10, b: 24 });
  expect(f.w).toBe(562);
  expect(f.h).toBe(186);
  expect(f.y(121)).toBeCloseTo(10, 10);
  expect(f.y(99)).toBeCloseTo(196, 10);
  expect(f.y(120)).toBeCloseTo(10 + 186 / 22, 10);
  // one inner date line, in the middle
  expect(f.columns).toEqual([1]);
});

test('labels that would repeat after rounding give three levels, and the label column follows the longest one', () => {
  const f = chartFrame({ values: [100, 101], at: [0, 1], width: 300, height: 200, label: (v) => (v >= 100.5 ? '$101' : 'about $100'), lastDate: 'Jan 6' });
  expect(f.levels).toEqual([101, 100.5, 100]);
  expect(f.pad.r).toBe(Math.ceil(10 * 6.4) + 8);
  expect(f.columns).toEqual([]);
});

test('a flat series still has a span: one level, in the middle of the plot', () => {
  const f = chartFrame({ values: [50, 50, 50, 50], at: [0, 1 / 3, 2 / 3, 1], width: 400, height: 120, label, lastDate: 'Jan 6' });
  expect(f.levels).toEqual([50]);
  expect(f.y(50)).toBeCloseTo(f.pad.t + f.h / 2, 10);
});

test('bodyOf: 80% of the slot, no upper limit, at least 1 px; a 4 px slot (the floor) draws a 3 px body and a 1 px gap', () => {
  expect(bodyOf(25)).toBe(20);
  expect(bodyOf(0.2)).toBe(1);
  expect(bodyOf(500)).toBe(400);
  expect(bodyOf(4)).toBe(3);
  expect(bodyOf(5)).toBe(4);
  expect(bodyOf(10)).toBe(8);
  expect(candlesThatFit(288)).toBe(72);
  expect(candlesThatFit(290)).toBe(72);
  expect(candlesThatFit(2)).toBe(1);
});

test('timePlaces: each point at its date, the first shown at the left edge and the last at the right; the pointer picks the nearest in time', () => {
  const frame = { pad: { l: 4, r: 40, t: 10, b: 24 }, w: 100 };
  // two month ends 30 days apart, then two days: days 0, 30, 31 and 40 over 100 px
  const days = [0, 30, 31, 40];
  const p = timePlaces(days, { from: 0, to: 3 }, frame);
  expect([0, 1, 2, 3].map(p.x)).toEqual([4, 79, 81.5, 104]);
  // 40 days on 100 px: 0.4 day a pixel
  expect(p.perPx).toBeCloseTo(0.4, 10);
  expect(p.dayAt(54)).toBeCloseTo(20, 10);
  // 50 px = day 18.4: nearer day 30 than day 0
  expect([0, 40, 54, 80, 500].map(p.at)).toEqual([0, 0, 1, 1, 3]);
  // a window from item 1: day 30 at the left edge, day 40 at the right
  const w = timePlaces(days, { from: 1, to: 3 }, frame);
  expect(w.x(1)).toBe(4);
  expect(w.x(3)).toBe(104);
  expect(w.at(-50)).toBe(1);
  expect(timeShares(days, { from: 0, to: 3 })).toEqual([0, 0.75, 0.775, 1]);
});

test('timeSlots: each candle in the middle of its bucket, an empty bucket an empty slot, the pointer picks the candle it is over', () => {
  const frame = { pad: { l: 4, r: 40, t: 10, b: 24 }, w: 280 };
  // three weekly candles, the second week has no closes: buckets 0-7, 14-21, 21-28 on 28 days = 280 px, 10 px a day
  const starts = [0, 14, 21];
  const ends = [7, 21, 28];
  const s = timeSlots(starts, ends, { from: 0, to: 2 }, frame, 7);
  expect(s.slot).toBe(70);
  expect(s.body).toBe(56);
  expect([0, 1, 2].map(s.x)).toEqual([39, 179, 249]);
  expect(s.days).toEqual([3.5, 17.5, 24.5]);
  // 100 px = day 9.6: the empty week, nearer the first candle; 150 px = day 14.6, over the second
  expect([4, 100, 150, 400].map(s.at)).toEqual([0, 0, 1, 2]);
  expect(bucketShares(starts, ends, { from: 0, to: 2 })).toEqual([0.125, 0.625, 0.875]);
  // 72 weekly buckets on 288 px: 4 px slots, the floor
  expect(timeSlots([0], [504], { from: 0, to: 0 }, { ...frame, w: 288 }, 7).slot).toBe(4);
});
