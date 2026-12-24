/// <reference types="bun" />
/// <reference lib="esnext" />
// The additional withholding of a year from its paychecks. Made-up amounts only
import { expect, test } from 'bun:test';
import { SIX, SIX_YEAR, paycheck } from '../../shared/fixtures/pay-six';
import { extraWithholding, periodsAddUp } from './pay-periods';

test('the estimate: paychecks with the same taxable pay against the lowest tax among them, neighbours in one run', () => {
  // any order in, the oldest first out
  expect(extraWithholding(SIX_YEAR, SIX.slice().reverse(), 'federalTax')).toEqual({
    key: 'federalTax', kind: 'estimate', amount: 375, names: [],
    runs: [{ from: '2026-02-13', to: '2026-02-27', n: 2, each: 150, total: 300 }, { from: '2026-03-31', to: '2026-03-31', n: 1, each: 75, total: 75 }],
    compared: 5, notCompared: 1, read: 6, of: 6,
  });
  expect(extraWithholding(SIX_YEAR, SIX, 'stateTax')).toMatchObject({ kind: 'estimate', amount: 0, runs: [], compared: 5, notCompared: 1 });
});

test('no estimate while a pay date is not read', () => {
  expect(extraWithholding(SIX_YEAR, SIX.slice(1), 'federalTax')).toMatchObject({ kind: 'reading', amount: 0, runs: [], read: 5, of: 6 });
});

test('an ADP line of its own is exact, no statement needed', () => {
  const pay = { ...SIX_YEAR, taxes: { ...SIX_YEAR.taxes, 'Federal Income Tax': 4_400, 'Federal Addl Tax': 375 } };
  expect(extraWithholding(pay, [], 'federalTax')).toMatchObject({ kind: 'exact', amount: 375, names: ['Federal Addl Tax'], runs: [] });
  expect(extraWithholding(pay, [], 'stateTax').kind).toBe('reading');
});

test('a raise: each taxable pay has its own usual tax, one run goes over it', () => {
  const raise = [paycheck('01-15', 4_000, 400, 100, 500, 150), paycheck('01-30', 4_000, 400, 100, 650, 150), paycheck('02-13', 4_300, 400, 100, 710, 160), paycheck('02-27', 4_300, 400, 100, 560, 160)];
  expect(extraWithholding({ ...SIX_YEAR, payDates: 4 }, raise, 'federalTax')).toMatchObject({
    runs: [{ from: '2026-01-30', to: '2026-02-13', n: 2, each: 150, total: 300 }], compared: 4, notCompared: 0,
  });
});

test('a paycheck that is not compared ends a run', () => {
  const days = [paycheck('01-15', 4_000, 400, 100, 500, 150), paycheck('01-30', 4_000, 400, 100, 650, 150), paycheck('02-13', 9_000, 900, 100, 1_900, 400), paycheck('02-27', 4_000, 400, 100, 650, 150)];
  expect(extraWithholding({ ...SIX_YEAR, payDates: 4 }, days, 'federalTax').runs.map((r) => [r.from, r.to, r.n])).toEqual([['2026-01-30', '2026-01-30', 1], ['2026-02-27', '2026-02-27', 1]]);
});

test('nothing comparable: every taxable pay is another', () => {
  const two = [paycheck('01-15', 4_000, 400, 100, 500, 150), paycheck('01-30', 4_300, 400, 100, 560, 160)];
  expect(extraWithholding({ ...SIX_YEAR, payDates: 2 }, two, 'federalTax')).toMatchObject({ kind: 'none', compared: 0, notCompared: 2 });
});

test('the paychecks add up to the year, a dollar off does not', () => {
  expect(periodsAddUp(SIX_YEAR, SIX)).toBe(true);
  expect(periodsAddUp(SIX_YEAR, SIX.slice(0, 5).concat(paycheck('03-31', 4_000, 400, 100, 574, 150)))).toBe(false);
  // a line the year does not name
  expect(periodsAddUp(SIX_YEAR, SIX.slice(0, 5).concat({ ...SIX[5]!, taxes: { ...SIX[5]!.taxes, 'City Wage Tax': 1 } }))).toBe(false);
});
