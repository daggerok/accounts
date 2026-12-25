/// <reference types="bun" />
/// <reference lib="esnext" />
// The years of the Taxes cards and what a past year lacks: made-up pay only
import { expect, test } from 'bun:test';
import type { PayYear, W2, WorkforceStore } from '../../shared/adp/workforce';
import type { TaxYtd } from '../../shared/tax-summary';
import { cardYears, nothingTaxed, pastYear, payGap, wagesGap, yearEndPay } from './tax-years';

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

test('the wages of a past year: known when its pay dates fill it, a gap with none', () => {
  const wf = store(pay('2026', 24, '2026-12-15'), pay('2025', 25), pay('2024', 24), pay('2023', 1));
  expect(payGap(wf, '2025', TODAY)).toBeNull(); // twice a month and one adjustment
  expect(payGap(wf, '2024', TODAY)).toBeNull();
  expect(payGap(wf, '2022', TODAY)).toEqual({ kind: 'no-pay' });
  expect(payGap(null, '2025', TODAY)).toEqual({ kind: 'no-pay' });
  // the year that still goes on has its own words
  expect(payGap(wf, '2026', TODAY)).toBeNull();
  expect(payGap(null, '2026', TODAY)).toBeNull();
});

test('another pay frequency is no gap; a pay that ended in the year is one', () => {
  expect(payGap(store(pay('2025', 52, '2025-12-26'), pay('2024', 26, '2024-12-27')), '2024', TODAY)).toBeNull();
  expect(payGap(store(pay('2025', 26, '2025-12-26'), pay('2024', 20, '2024-09-27')), '2024', TODAY)).toEqual({ kind: 'ends-early', day: '2024-09-27' });
});

test('one statement: at the end of the year its year-to-date amounts are the year, in March they are not', () => {
  const w2 = (amount: number, o: Partial<W2> = {}): W2 => ({ year: '2023', form: 'W2', jurisdiction: 'US', amount, label: '', asOf: '', ...o });
  const at = (last: string, forms: W2[] = [], o: Partial<PayYear> = {}): WorkforceStore => ({ ...store(pay('2025', 25), { ...pay('2023', 1, last), wages: 60_000, otherPretax: 2_000, ...o }), w2: forms });
  type Both = [ReturnType<typeof payGap>, ReturnType<typeof yearEndPay>];
  const both = (wf: WorkforceStore): Both => [payGap(wf, '2023', TODAY), yearEndPay(wf, '2023', TODAY)];
  const known = (w: boolean): Both => [null, { kind: 'year-end', n: 1, day: '2023-12-29', w2: w }];
  expect(both(at('2023-12-29'))).toEqual(known(false));
  // box 1 is 58,000; a taxable benefit of 500 keeps it within 1%
  expect(both(at('2023-12-29', [w2(58_500)]))).toEqual(known(true));
  // two W-2s of the year are one sum; another year, another form and a state's copy are none of it
  expect(both(at('2023-12-29', [w2(30_000), w2(28_000), w2(9_000, { year: '2022' }), w2(9_000, { form: '1095C' }), w2(9_000, { jurisdiction: 'NJ' })]))).toEqual(known(true));
  // the W-2 has more than the statement: its amounts did not start on January 1
  expect(both(at('2023-12-29', [w2(90_000)]))).toEqual([{ kind: 'w2-differs', day: '2023-12-29' }, null]);
  // a W-2 that agrees does not fill the rest of the year
  expect(both(at('2023-03-31', [w2(58_000)]))).toEqual([{ kind: 'ends-early', day: '2023-03-31' }, null]);
  expect(both(at('2023-12-17'))).toEqual([{ kind: 'ends-early', day: '2023-12-17' }, null]);
  expect(both(at('2023-12-18'))[0]).toBeNull();
  // the newest statement is not read yet: the amounts are of an earlier day
  expect(both(at('2023-12-29', [], { readPayDate: '2023-06-30' }))).toEqual([{ kind: 'ends-early', day: '2023-06-30' }, null]);
});

test('a year with all its pay dates needs no year-end words, whatever its W-2; a year that goes on has none', () => {
  const wf: WorkforceStore = { ...store(pay('2026', 1, '2026-12-22'), pay('2025', 24)), w2: [{ year: '2025', form: 'W2', jurisdiction: 'US', amount: 30_000, label: '', asOf: '' }] };
  expect([payGap(wf, '2025', TODAY), yearEndPay(wf, '2025', TODAY), yearEndPay(wf, '2026', TODAY)]).toEqual([null, null, null]);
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
