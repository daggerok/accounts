/// <reference types="bun" />
/// <reference lib="esnext" />
// The additional withholding of a year from its paychecks. Made-up amounts only
import { expect, test } from 'bun:test';
import { SIX, SIX_YEAR, paycheck } from '../../shared/fixtures/pay-six';
import { extraWithholding, listStart, periodsAddUp } from './pay-periods';

test('the estimate: paychecks with the same taxable pay against the lowest tax among them, neighbours in one run', () => {
  // any order in, the oldest first out
  expect(extraWithholding(SIX_YEAR, SIX.slice().reverse(), 'federalTax')).toEqual({
    key: 'federalTax', kind: 'estimate', amount: 375, names: [],
    runs: [{ from: '2026-02-13', to: '2026-02-27', n: 2, each: 150, total: 300 }, { from: '2026-03-31', to: '2026-03-31', n: 1, each: 75, total: 75 }],
    compared: 5, notCompared: 1, read: 6, of: 6, known: 0, statements: 6,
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

const slip = (i: number, federalExtra?: number | null, stateExtra?: number | null) => ({ ...SIX[i]!, federalExtra, stateExtra });

test('the PDFs: an amount that never changed is seen, federal and state, neighbours in one run', () => {
  const all = SIX.map((_, i) => slip(i, 50, i < 2 ? 10 : 0));
  expect(extraWithholding(SIX_YEAR, all, 'federalTax')).toEqual({
    key: 'federalTax', kind: 'pdf', amount: 300, names: [], runs: [{ from: '2026-01-15', to: '2026-03-31', n: 6, each: 50, total: 300 }], compared: 0, notCompared: 0, read: 6, of: 6, known: 6, statements: 6,
  });
  expect(extraWithholding(SIX_YEAR, all, 'stateTax')).toMatchObject({ kind: 'pdf', amount: 20, runs: [{ from: '2026-01-15', to: '2026-01-30', n: 2, each: 10, total: 20 }] });
});

test('PDFs not read or not understood are counted, end a run and are never $0; with none known the estimate stays', () => {
  const some = [slip(0, 50), slip(1, null), slip(2, 50), slip(3, 0), slip(4), slip(5, 75)];
  expect(extraWithholding(SIX_YEAR, some, 'federalTax')).toMatchObject({ kind: 'pdf', amount: 175, known: 4, statements: 6, runs: [{ n: 1, each: 50 }, { n: 1, each: 50 }, { n: 1, each: 75 }] });
  // a pay date whose statement is not read yet counts as one more
  expect(extraWithholding(SIX_YEAR, some.slice(1), 'federalTax')).toMatchObject({ kind: 'pdf', known: 3, statements: 6 });
  expect(extraWithholding(SIX_YEAR, SIX.map((_, i) => slip(i, null, null)), 'federalTax')).toMatchObject({ kind: 'estimate', amount: 375, known: 0 });
});

test('a line of its own comes before the PDFs, and an amount asked for is never more than the tax of its paycheck', () => {
  const pay = { ...SIX_YEAR, taxes: { ...SIX_YEAR.taxes, 'Federal Income Tax': 4_400, 'Federal Addl Tax': 375 } };
  expect(extraWithholding(pay, SIX.map((_, i) => slip(i, 50)), 'federalTax')).toMatchObject({ kind: 'exact', amount: 375 });
  const untaxed = { ...slip(1, 50), taxes: {} };
  expect(extraWithholding(SIX_YEAR, [slip(0, 50), untaxed], 'federalTax').amount).toBe(50);
});

test("a year ADP's list starts in the middle of: the oldest one, when its paychecks are less than the year", () => {
  const of = (statements: typeof SIX, years = [{ ...SIX_YEAR, payDates: statements.length }]) => ({ version: 1 as const, at: '', years, w2: [], statements });
  expect(listStart(of(SIX.slice(4)), '2026')).toBe('2026-03-13');
  expect(listStart(of(SIX), '2026')).toBeNull();
  // not every pay date read yet, or an older year is there: nothing is said
  expect(listStart(of(SIX.slice(4), [SIX_YEAR]), '2026')).toBeNull();
  expect(listStart(of(SIX.slice(4), [{ ...SIX_YEAR, payDates: 2 }, { ...SIX_YEAR, year: '2025' }]), '2026')).toBeNull();
  // the first paycheck of a new job adds up to its year
  const job = SIX.slice(5);
  expect(listStart(of(job, [{ ...SIX_YEAR, payDates: 1, wages: 4_000, taxes: { ...job[0]!.taxes } }]), '2026')).toBeNull();
});
