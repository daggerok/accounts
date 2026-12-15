/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { migrateGroupNames, clickGroup, groupOpen, listCount, arrangeGroups, listsShown, splitGroups, toggleGroup } from './column-groups';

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

test('arrange: Fidelity groups fill the first list, our groups share the others whole', () => {
  const f = (name: string, size: number) => ({ name, size, ours: false });
  const o = (name: string, size: number) => ({ name, size, ours: true });
  // our groups of 8, 9, 79, 9, 4 and 26 rows in three lists, whole: 8+9 (19 rows with heads), 79 alone (80), 9+4+26 (42)
  const own = [o('O1', 8), o('O2', 9), o('O3', 79), o('O4', 9), o('O5', 4), o('O6', 26)];
  // mixed in the input order, Fidelity groups come out first
  const r = arrangeGroups([own[0]!, f('F1', 12), own[1]!, own[2]!, f('F2', 40), own[3]!, own[4]!, own[5]!], 4);
  expect(r[0]).toEqual(['F1', 'F2']);
  expect(r.slice(1)).toEqual([['O1', 'O2'], ['O3'], ['O4', 'O5', 'O6']]);
  expect(r.flat().sort()).toEqual(['F1', 'F2', 'O1', 'O2', 'O3', 'O4', 'O5', 'O6']);
  // two lists (narrow): Fidelity first, all our groups in the second
  expect(arrangeGroups([o('O1', 3), f('F1', 5), o('O2', 4)], 2)).toEqual([['F1'], ['O1', 'O2']]);
  // no Fidelity group: ours use every list; no own group: Fidelity alone, the rest empty
  expect(arrangeGroups([o('O1', 3), o('O2', 3)], 2)).toEqual([['O1'], ['O2']]);
  expect(arrangeGroups([f('F1', 3), f('F2', 3)], 3)).toEqual([['F1', 'F2'], [], []]);
  // one list takes all
  expect(arrangeGroups([f('F1', 3), o('O1', 3)], 1)).toEqual([['F1', 'O1']]);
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

test('folded names saved before PR 719 get the new names, others and order stay, repeats go, a second run changes nothing', () => {
  const old = ['Our columns: DRIP', 'Gain/loss', 'Наши столбцы: итоговый доход', 'Наши колонки: Критерии покупки', 'Our columns: Candle levels', 'Our DRIP'];
  const once = migrateGroupNames(old);
  expect(once).toEqual(['Our DRIP', 'Gain/loss', 'Наш итоговый доход', 'Наши критерии покупки', 'Our Candle levels']);
  expect(migrateGroupNames(once)).toEqual(once);
  expect(migrateGroupNames([])).toEqual([]);
  expect(old[0]).toBe('Our columns: DRIP');
});
