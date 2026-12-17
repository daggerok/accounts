/// <reference types="bun" />
// The annual numbers and their formulas (plan composable-screener, step 4); every number is made up
import { expect, test } from 'bun:test';
import { cagrPct, covPct, maxDrawdownPct, parseAnnual, yoyPct } from './annual-rows';

test('yoyPct: growth of one year, none from a base at or below zero', () => {
  expect(yoyPct(110, 100)).toBeCloseTo(10, 9);
  expect(yoyPct(100, 0)).toBeNull();
  expect(yoyPct(100, -5)).toBeNull();
  expect(yoyPct(null, 100)).toBeNull();
  expect(yoyPct(100, undefined)).toBeNull();
});

test('cagrPct: compound growth a year, none when either end is at or below zero', () => {
  expect(cagrPct(133.1, 100, 3)).toBeCloseTo(10, 6);
  expect(cagrPct(-1, 100, 3)).toBeNull();
  expect(cagrPct(100, 0, 3)).toBeNull();
  expect(cagrPct(null, 100, 3)).toBeNull();
});

test('covPct: standard deviation over the mean', () => {
  expect(covPct([100, 100, 100])).toBe(0);
  expect(covPct([90, 100, 110])).toBeCloseTo(8.164966, 6);
  expect(covPct([])).toBeNull();
  expect(covPct([-1, -2])).toBeNull();
});

test('maxDrawdownPct: the largest fall from the best so far', () => {
  expect(maxDrawdownPct([100, 120, 60, 90])).toBe(50);
  expect(maxDrawdownPct([1, 2, 3])).toBe(0);
  expect(maxDrawdownPct([])).toBe(0);
});

test('parseAnnual: columns by name, newest first, a missing column is nulls, another shape is null', () => {
  const a = parseAnnual({ annual: { fields: ['end', 'revenue', 'netIncome', 'fcf', 'debt', 'cash'], rows: [['2025-12-31', 110, 10, 8, 50, 20], ['2024-12-31', 100, 9, 7, 45, 25]] } })!;
  expect(a.revenue).toEqual([110, 100]);
  expect(a.fcf).toEqual([8, 7]);
  expect(a.end).toEqual(['2025-12-31', '2024-12-31']);
  expect(parseAnnual({ quarters: {} })).toBeNull();
  expect(parseAnnual(null)).toBeNull();
  expect(parseAnnual({ annual: { fields: ['end', 'revenue'], rows: [] } })).toBeNull();
  const b = parseAnnual({ annual: { fields: ['end', 'revenue', 'grossProfit'], rows: [['2025-12-31', 'x', 1], ['2024-12-31', null, 2]] } })!;
  expect(b.revenue).toEqual([null, null]);
  expect(b.cash).toEqual([null, null]);
});
