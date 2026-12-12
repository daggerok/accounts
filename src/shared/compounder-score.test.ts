/// <reference types="bun" />
// The computed compounder columns on made-up levels (Demo, AAAA, DEMO), nine criteria with made-up ids
import { expect, test } from 'bun:test';
import { breakdownOf, computedKey, computedKind, computedValue, isComputedKey, levelsOf, scale03, statsOf } from './compounder-score';
import { isCsKey } from './compounders';

const ids = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9'].map((id) => ({ id }));
// raw levels as the dataset gives them: -3..+2, null = N/A
const row = (...v: (number | null)[]) => Object.fromEntries(ids.map((d, i) => [d.id, v[i] ?? null]));

test('the scale: below 0 is 0, so-so 1, good 2, great 3', () => {
  expect([-3, -2, -1, 0, 1, 2, 3].map(scale03)).toEqual([0, 0, 0, 1, 2, 3, 3]);
  expect(levelsOf(row(-2, 0, 1, 2), ids)).toEqual([0, 1, 2, 3, null, null, null, null, null]);
});

test('3 known of 9: N/A on uses those 3, off counts N/A as 0 over all nine', () => {
  const lv = levelsOf(row(2, 1, 0), ids); // 3, 2, 1
  expect(statsOf(lv, true)).toEqual({ score: 6, average: 2, median: 2, known: 3 });
  expect(statsOf(lv, false)).toEqual({ score: 6, average: 6 / 9, median: 0, known: 3 });
});

test('0 known: N/A with N/A on, zeros with it off; the count is 0 either way', () => {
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

// made-up criteria and measures: d1 reads two measures, d2 one, d3 none given for this row
const defs = ['d1', 'd2', 'd3'].map((id, i) => ({ id, icon: '*', group: 'g', reads: i === 0 ? ['m1', 'm2'] : i === 1 ? ['m3'] : ['m9'], range: [-3, 3] as [number, number], name: { en: `Name ${id}`, ru: `Имя ${id}` }, tip: { en: 'tip', ru: 'подсказка' }, levels: 'high: 1, 2 (+2..-1), else -2', substitute: false }));
const measures = [{ id: 'm1', name: { en: 'M1', ru: 'М1' }, formula: { en: 'f1', ru: 'ф1' } }, { id: 'm2', name: { en: 'M2', ru: 'М2' }, formula: { en: 'f2', ru: 'ф2' } }, { id: 'm3', name: { en: 'M3', ru: 'М3' }, formula: { en: 'f3', ru: 'ф3' } }];

test('breakdown: a row per criterion with its level, scaled level and the raw values it reads; N/A rows have no level', () => {
  const entry = { d1: 2, d2: null, d3: -1, m1: 12.345, m2: 'x', m3: 7 };
  const b = breakdownOf(entry, defs, measures, true);
  expect(b.rows.map((r) => [r.id, r.level, r.scaled])).toEqual([['d1', 2, 3], ['d2', null, null], ['d3', -1, 0]]);
  expect(b.rows[0]!.values.map((v) => [v.id, v.value, v.formula.en])).toEqual([['m1', 12.345, 'f1']]);
  expect(b.rows[1]!.values.map((v) => v.id)).toEqual(['m3']);
  expect(b.rows[2]!.values).toEqual([]);
  expect(b.stats).toEqual({ score: 3, average: 1.5, median: 1.5, known: 2 });
});

test('breakdown: N/A off counts all criteria with N/A as 0, and equals the column numbers', () => {
  const entry = { d1: 2, d2: null, d3: -1 };
  const off = breakdownOf(entry, defs, measures, false);
  expect(off.stats).toEqual({ score: 3, average: 1, median: 0, known: 2 });
  (['score', 'average', 'median', 'known'] as const).forEach((k) => expect(computedValue(k, entry, defs, false)).toBe(off.stats![k]));
  expect(breakdownOf(undefined, defs, measures, true).stats).toBeUndefined();
});
