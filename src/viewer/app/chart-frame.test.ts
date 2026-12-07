/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { candlesThatFit, chartFrame, places, slots } from './chart-frame';

const label = (v: number) => `$${v}`;

test('the frame of a small series: five distinct levels, the label column, the plot and the y scale', () => {
  const f = chartFrame({ values: [100, 110, 120], count: 3, width: 600, height: 220, label, lastDate: 'Jan 6' });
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
  const f = chartFrame({ values: [100, 101], count: 2, width: 300, height: 200, label: (v) => (v >= 100.5 ? '$101' : 'about $100'), lastDate: 'Jan 6' });
  expect(f.levels).toEqual([101, 100.5, 100]);
  expect(f.pad.r).toBe(Math.ceil(10 * 6.4) + 8);
  expect(f.columns).toEqual([]);
});

test('a flat series still has a span: one level, in the middle of the plot', () => {
  const f = chartFrame({ values: [50, 50, 50, 50], count: 4, width: 400, height: 120, label, lastDate: 'Jan 6' });
  expect(f.levels).toEqual([50]);
  expect(f.y(50)).toBeCloseTo(f.pad.t + f.h / 2, 10);
});

test('slots: each item in the middle of its own slot, the body 70% of it within 1 and 32 px, the pointer finds its item', () => {
  const frame = { pad: { l: 4, r: 40, t: 10, b: 24 }, w: 100 };
  const s = slots(4, frame);
  expect(s.slot).toBe(25);
  expect(s.body).toBe(17);
  expect([0, 1, 3].map(s.x)).toEqual([16.5, 41.5, 91.5]);
  expect([0, 4, 29, 104, 500].map(s.at)).toEqual([0, 0, 1, 3, 3]);
  expect(slots(500, frame).body).toBe(1);
  expect(slots(2, { ...frame, w: 1000 }).body).toBe(32);
  // a window from item 10 (the zoom of a later phase): item 10 stands in the first slot
  const w = slots(4, frame, 10);
  expect(w.x(10)).toBe(16.5);
  expect(w.at(30)).toBe(11);
});

test('the candle floor: a 4 px slot draws a 3 px body and a 1 px gap; candlesThatFit counts the slots of 4 px', () => {
  const frame = { pad: { l: 4, r: 40, t: 10, b: 24 }, w: 288 };
  // 72 candles on 288 px: 4 px each, 70% would be 2 px, the floor keeps 3
  const s = slots(72, frame);
  expect(s.slot).toBe(4);
  expect(s.body).toBe(3);
  expect(s.step).toBe(4);
  // 5 px: 70% = 3; 10 px: 7
  expect(slots(10, { ...frame, w: 50 }).body).toBe(3);
  expect(slots(10, { ...frame, w: 100 }).body).toBe(7);
  expect(candlesThatFit(288)).toBe(72);
  expect(candlesThatFit(290)).toBe(72);
  expect(candlesThatFit(2)).toBe(1);
});

test('places: the line from the left edge to the right, the pointer picks the nearest item, a window from item 100', () => {
  const frame = { pad: { l: 4, r: 40, t: 10, b: 24 }, w: 100 };
  // 5 items: 25 px apart, at 4, 29, 54, 79, 104
  const p = places(5, frame);
  expect(p.step).toBe(25);
  expect([0, 1, 4].map(p.x)).toEqual([4, 29, 104]);
  // 16 px is 12 px past the first item, nearer the first (rounds 0.48 down); 17 is 13 past, the second
  expect([0, 16, 17, 104, 500].map(p.at)).toEqual([0, 0, 1, 4, 4]);
  const w = places(5, frame, 100);
  expect(w.x(100)).toBe(4);
  expect(w.x(104)).toBe(104);
  expect(w.at(54)).toBe(102);
});
