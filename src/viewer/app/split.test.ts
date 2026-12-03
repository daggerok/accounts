/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { asSplit, asSplits, dragSplit, evenSplit } from './split';

test('nothing saved, a wrong count or a bad number gives equal shares; saved shares are scaled to sum to 1', () => {
  expect(evenSplit(2)).toEqual([0.5, 0.5]);
  expect(asSplit(undefined, 3)).toEqual(evenSplit(3));
  expect(asSplit([0.5, 0.5], 3)).toEqual(evenSplit(3));
  expect(asSplit([0.5, -1], 2)).toEqual([0.5, 0.5]);
  expect(asSplit([0.5, 'x'], 2)).toEqual([0.5, 0.5]);
  expect(asSplit([3, 1], 2)).toEqual([0.75, 0.25]);
});

test('a dragged border moves share from one neighbour to the other, never below the least', () => {
  const s = dragSplit([0.5, 0.5], 0, 0.2);
  expect(s[0]).toBeCloseTo(0.7);
  expect(s[1]).toBeCloseTo(0.3);
  // as far as the right pane allows, then it stops
  const far = dragSplit([0.5, 0.5], 0, 0.9);
  expect(far[0]).toBeCloseTo(0.85);
  expect(far[1]).toBeCloseTo(0.15);
  expect(dragSplit([0.5, 0.5], 0, -0.9)[0]).toBeCloseTo(0.15);
  // three panes: the middle border touches only the last two
  const t = dragSplit(evenSplit(3), 1, 0.1);
  expect(t[0]).toBeCloseTo(1 / 3);
  expect(t[1]).toBeCloseTo(1 / 3 + 0.1);
  expect(t[2]).toBeCloseTo(1 / 3 - 0.1);
  // a pane already under the least (an old save) is never pushed further
  expect(dragSplit([0.9, 0.1], 0, 0.05)).toEqual([0.9, 0.1]);
  // no border there
  expect(dragSplit([0.5, 0.5], 1, 0.1)).toEqual([0.5, 0.5]);
});

test('saved shares by set keep only lists of positive numbers', () => {
  expect(asSplits({ 'D,M': [0.6, 0.4], 'W': [1], 'M,W': [0.5, 'x'], 'D,W': 3 })).toEqual({ 'D,M': [0.6, 0.4] });
  expect(asSplits(null)).toEqual({});
  expect(asSplits([1, 2])).toEqual({});
});
