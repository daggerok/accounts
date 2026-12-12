/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { groupOpen, splitAt, toggleGroup } from './column-groups';

test('a click folds an open group and opens a folded one, the others stay', () => {
  expect(toggleGroup([], 'Demo group A')).toEqual(['Demo group A']);
  expect(toggleGroup(['Demo group A'], 'Demo group B')).toEqual(['Demo group A', 'Demo group B']);
  expect(toggleGroup(['Demo group A', 'Demo group B'], 'Demo group A')).toEqual(['Demo group B']);
});

test('the input list is not changed', () => {
  const closed = ['Demo group A'];
  toggleGroup(closed, 'Demo group A');
  expect(closed).toEqual(['Demo group A']);
});

test('open unless folded; any filter text opens every shown group', () => {
  expect(groupOpen([], 'Demo group A', '')).toBe(true);
  expect(groupOpen(['Demo group A'], 'Demo group A', '')).toBe(false);
  expect(groupOpen(['Demo group A'], 'Demo group B', '')).toBe(true);
  expect(groupOpen(['Demo group A'], 'Demo group A', 'demo')).toBe(true);
  expect(groupOpen(['Demo group A'], 'Demo group A', '   ')).toBe(false);
});

test('split: whole groups, their order, the two lists about as high', () => {
  expect(splitAt([])).toBe(0);
  expect(splitAt([5])).toBe(1);
  expect(splitAt([5, 5])).toBe(1);
  expect(splitAt([2, 2, 2, 2])).toBe(2);
  // 11 + 4 + 4 + 3 rows: the big group alone (11 vs 11), not 15 vs 7
  expect(splitAt([10, 3, 3, 2])).toBe(1);
  // a tie keeps the earlier place
  expect(splitAt([3, 3, 3])).toBe(1);
  expect(splitAt([1, 1, 1, 1, 8])).toBe(4);
});
