/// <reference types="bun" />
// The computed compounder columns on made-up levels (Demo, AAAA, DEMO), nine criteria with made-up ids
import { expect, test } from 'bun:test';
import { computedKey, computedKind, computedValue, isComputedKey, levelsOf, scale03, statsOf } from './compounder-score';
import { isCsKey } from './compounders';

const ids = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9'].map((id) => ({ id }));
// raw levels as the dataset gives them: -3..+2, null = N/A
const row = (...v: (number | null)[]) => Object.fromEntries(ids.map((d, i) => [d.id, v[i] ?? null]));

test('the scale: below 0 is 0, so-so 1, good 2, great 3', () => {
  expect([-3, -2, -1, 0, 1, 2, 3].map(scale03)).toEqual([0, 0, 0, 1, 2, 3, 3]);
  expect(levelsOf(row(-2, 0, 1, 2), ids)).toEqual([0, 1, 2, 3, null, null, null, null, null]);
});

test('3 known of 9: keep N/A on uses those 3, off counts N/A as 0 over all nine', () => {
  const lv = levelsOf(row(2, 1, 0), ids); // 3, 2, 1
  expect(statsOf(lv, true)).toEqual({ score: 6, average: 2, median: 2, known: 3 });
  expect(statsOf(lv, false)).toEqual({ score: 6, average: 6 / 9, median: 0, known: 3 });
});

test('0 known: N/A with keep N/A on, zeros with it off; the count is 0 either way', () => {
  const none = levelsOf(row(), ids);
  expect(statsOf(none, true)).toBeUndefined();
  expect(computedValue('score', row(), ids, true)).toBeUndefined();
  expect(computedValue('known', row(), ids, true)).toBe(0);
  expect(statsOf(none, false)).toEqual({ score: 0, average: 0, median: 0, known: 0 });
});

test('all 9 known: both modes agree', () => {
  const e = row(2, 2, 2, 1, 1, 0, 0, -1, -3); // 3 3 3 2 2 1 1 0 0
  expect(statsOf(levelsOf(e, ids), true)).toEqual(statsOf(levelsOf(e, ids), false));
  expect(statsOf(levelsOf(e, ids), true)).toEqual({ score: 15, average: 15 / 9, median: 2, known: 9 });
});

test('N/A is not the level 0: a level 0 (not ok) is known, N/A is not', () => {
  const bad = row(-2, -2, -2); // three known, all not ok
  expect(computedValue('known', bad, ids, true)).toBe(3);
  expect(computedValue('score', bad, ids, true)).toBe(0);
  expect(computedValue('average', bad, ids, true)).toBe(0);
  expect(computedValue('known', row(), ids, false)).toBe(0);
});

test('median of an even count is the mean of the two middle values', () => {
  expect(computedValue('median', row(2, 0, -1, 1), ids, true)).toBe(1.5); // 3 1 0 2 -> 0 1 2 3
  expect(computedValue('median', row(2, 0), ids, true)).toBe(2); // 3 1
  expect(computedValue('median', row(2, 0, 1), ids, false)).toBe(0); // nine values, six zeros
});

test('no row or no criteria: no number; the keys are compounder keys of their own', () => {
  expect(computedValue('score', undefined, ids, true)).toBeUndefined();
  expect(computedValue('known', row(1), [], true)).toBeUndefined();
  expect(isComputedKey(computedKey('median')) && isCsKey(computedKey('median'))).toBe(true);
  expect(computedKind('cs:~average')).toBe('average');
  expect(computedKind('cs:demo')).toBeNull();
});
