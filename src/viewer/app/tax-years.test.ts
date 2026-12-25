/// <reference types="bun" />
/// <reference lib="esnext" />
// The years of the Taxes cards and what a past year lacks: made-up pay only
import { expect, test } from 'bun:test';
import type { PayYear, WorkforceStore } from '../../shared/adp/workforce';
import type { TaxYtd } from '../../shared/tax-summary';
import { cardYears, nothingTaxed, pastYear, payGap, wagesGap } from './tax-years';

const pay = (year: string, payDates: number, last = `${year}-12-31`): PayYear => ({
  year, lastPayDate: last, payDates, readPayDate: last, wages: 1_000 * payDates, federalTax: 0, socialSecurityTax: 0, medicareTax: 0, stateTax: 0, stateDisabilityTax: 0,
  familyLeaveTax: 0, stateUnemploymentTax: 0, otherTaxes: 0, taxes: {}, pretax401k: 0, roth401k: 0, otherPretax: 0, asOf: '2026-12-24T00:00:00Z',
});
const store = (...years: PayYear[]): WorkforceStore => ({ version: 1, at: '2026-12-24T00:00:00Z', years, w2: [] });
const ytd = (o: Partial<TaxYtd> = {}): TaxYtd => ({ asOf: '2026-12-24', boxes: { '1099-DIV 1A': 0 }, shortTerm: null, longTerm: null, ...o });
const TODAY = '2026-12-24';

test('the years of Fidelity and of ADP together, the newest first', () => {
  const wf = store(pay('2026', 24), pay('2024', 24), pay('2023', 1));
  expect(cardYears({ years: { '2026': { X1: ytd() }, '2025': { X1: ytd() } } }, wf)).toEqual(['2026', '2025', '2024', '2023']);
  expect(cardYears(undefined, wf)).toEqual(['2026', '2024', '2023']);
  expect(cardYears({ years: { '2026': { X1: ytd() } } }, null)).toEqual(['2026']);
  expect(cardYears(undefined, null)).toEqual([]);
});

test('a year is past from the January 1 after it', () => {
  expect([pastYear('2025', TODAY), pastYear('2026', TODAY), pastYear('2026', '2027-01-01'), pastYear('', TODAY)]).toEqual([true, false, true, false]);
});

test('the wages of a past year: known when its pay dates fill it, a gap with none or a few', () => {
  const wf = store(pay('2026', 24, '2026-12-15'), pay('2025', 25), pay('2024', 24), pay('2023', 1));
  expect(payGap(wf, '2025', TODAY)).toBeNull(); // twice a month and one adjustment
  expect(payGap(wf, '2024', TODAY)).toBeNull();
  expect(payGap(wf, '2023', TODAY)).toEqual({ kind: 'few-pay', n: 1, usual: 25 });
  expect(payGap(wf, '2022', TODAY)).toEqual({ kind: 'no-pay' });
  expect(payGap(null, '2025', TODAY)).toEqual({ kind: 'no-pay' });
  // the year that still goes on has its own words
  expect(payGap(wf, '2026', TODAY)).toBeNull();
  expect(payGap(null, '2026', TODAY)).toBeNull();
});

test('another pay frequency is no gap; a pay that ended in the year is one', () => {
  expect(payGap(store(pay('2025', 52, '2025-12-26'), pay('2024', 26, '2024-12-27')), '2024', TODAY)).toBeNull();
  expect(payGap(store(pay('2025', 26, '2025-12-26'), pay('2024', 20, '2024-09-27')), '2024', TODAY)).toEqual({ kind: 'few-pay', n: 20, usual: 26 });
});

test('gross wages typed in Settings close the gap of the wages', () => {
  expect(wagesGap(null, { typed: ['grossWages'] }, '2025', TODAY)).toBeNull();
  expect(wagesGap(null, { typed: ['pretax401k'] }, '2025', TODAY)).toEqual({ kind: 'no-pay' });
});

test('nothing taxed: every box zero and no gain; no account is not an answer', () => {
  expect(nothingTaxed([ytd(), ytd()])).toBe(true);
  expect(nothingTaxed([])).toBe(false);
  expect(nothingTaxed([ytd(), ytd({ boxes: { '1099-INT 1': 0.01 } })])).toBe(false);
  expect(nothingTaxed([ytd({ longTerm: -5 })])).toBe(false);
});
