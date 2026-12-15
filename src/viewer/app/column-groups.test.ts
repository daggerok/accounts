/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { clickGroup, groupOpen, listCount, listsShown, splitGroups, toggleGroup } from './column-groups';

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

test('split: whole groups, their order, every list about as high', () => {
  expect(splitGroups([], 4)).toEqual([0, 0, 0, 0]);
  expect(splitGroups([5], 4)).toEqual([1, 0, 0, 0]);
  expect(splitGroups([5, 5], 2)).toEqual([1, 1]);
  expect(splitGroups([2, 2, 2, 2], 2)).toEqual([2, 2]);
  expect(splitGroups([2, 2, 2, 2], 4)).toEqual([1, 1, 1, 1]);
  // 11 + 4 + 4 + 3 rows in two lists: the big group alone (11 vs 11), not 15 vs 7
  expect(splitGroups([10, 3, 3, 2], 2)).toEqual([1, 3]);
  expect(splitGroups([1, 1, 1, 1, 8], 2)).toEqual([4, 1]);
  // one list takes everything
  expect(splitGroups([3, 3, 3], 1)).toEqual([3]);
  // 19 invented groups of very different sizes in 4 lists: the heights come within one group of each other
  const sizes = [30, 20, 25, 15, 18, 5, 9, 4, 12, 7, 10, 6, 8, 3, 11, 6, 9, 5, 3];
  const counts = splitGroups(sizes, 4);
  expect(counts.reduce((a, b) => a + b, 0)).toBe(sizes.length);
  let at = 0;
  const heights = counts.map((c) => { const h = sizes.slice(at, at + c).reduce((a, b) => a + b + 1, 0); at += c; return h; });
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(Math.max(...sizes) + 1);
  expect(heights.every((h) => h > 0)).toBe(true);
});

test('list count follows the width: 4 lists wide, 3 and 2 medium', () => {
  expect(listCount(1920)).toBe(4);
  expect(listCount(1440)).toBe(4);
  expect(listCount(1280)).toBe(4);
  expect(listCount(1100)).toBe(3);
  expect(listCount(800)).toBe(2);
});

test('a click during a search folds and opens the group for that search only; the saved list stays; new text resets it', () => {
  const saved = ['Demo group B'];
  expect(groupOpen(saved, 'Demo group A', 'demo', {})).toBe(true);
  const c1 = clickGroup(saved, {}, 'Demo group A', 'demo');
  expect(c1.closed).toEqual(saved);
  expect(groupOpen(saved, 'Demo group A', 'demo', c1.override)).toBe(false);
  expect(groupOpen(saved, 'Demo group B', 'demo', c1.override)).toBe(true);
  const c2 = clickGroup(saved, c1.override, 'Demo group A', 'demo');
  expect(groupOpen(saved, 'Demo group A', 'demo', c2.override)).toBe(true);
  expect(c2.closed).toEqual(saved);
  // text changed: the component passes an empty override again
  expect(groupOpen(saved, 'Demo group A', 'demox', {})).toBe(true);
  // without a search the click saves as before and ignores the override
  expect(clickGroup(saved, {}, 'Demo group A', '').closed).toEqual(['Demo group B', 'Demo group A']);
  expect(groupOpen(saved, 'Demo group B', '', { 'Demo group B': true })).toBe(false);
});

test('an empty filter shows every list, a filter only the lists with a match, none found says so', () => {
  expect(listsShown('', [2, 0, 1])).toEqual({ show: [true, true, true], none: false });
  expect(listsShown('  ', [0, 0, 0])).toEqual({ show: [true, true, true], none: false });
  expect(listsShown('tag', [2, 0, 1])).toEqual({ show: [true, false, true], none: false });
  expect(listsShown('tag', [0, 0, 1])).toEqual({ show: [false, false, true], none: false });
  expect(listsShown('zzz', [0, 0, 0])).toEqual({ show: [false, false, false], none: true });
});
