/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { chartFrame } from './chart-frame';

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
