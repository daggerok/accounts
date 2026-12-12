/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { clickGroup, groupOpen, listsShown, splitAt, toggleGroup } from './column-groups';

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
