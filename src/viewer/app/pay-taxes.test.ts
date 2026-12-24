/// <reference types="bun" />
/// <reference lib="esnext" />
// The ADP Workforce pay under the scope tree: the Work leaf, its years, the lines of the pay card. Made-up amounts only
import { expect, test } from 'bun:test';
import type { PayYear, WorkforceStore } from '../../shared/adp/workforce';
import { SIX_STORE, SIX_YEAR } from '../../shared/fixtures/pay-six';
import { federalWages, hasPay, njWages, payView, payYears, sumUsd, taxNamesOf } from './pay-taxes';

const year = (y: string, taxes: Record<string, number>): PayYear => ({
  year: y, lastPayDate: `${y}-11-28`, payDates: 24, readPayDate: `${y}-11-28`, wages: 1000.1, federalTax: 0, socialSecurityTax: 0, medicareTax: 0,
  stateTax: 0, stateDisabilityTax: 0, familyLeaveTax: 0, stateUnemploymentTax: 0, otherTaxes: 0, taxes, pretax401k: 100.2, roth401k: 50.3, otherPretax: 20.4, asOf: '2026-12-01T10:00:00Z',
});
const store = (years: PayYear[], w2: WorkforceStore['w2'] = []): WorkforceStore => ({ version: 1, at: '2026-12-01T10:00:00Z', years, w2 });

test('the Work leaf stands while the read has a pay year or a W-2', () => {
  expect(hasPay(null)).toBe(false);
  expect(hasPay(store([]))).toBe(false);
  expect(hasPay(store([year('2026', {})]))).toBe(true);
  expect(hasPay(store([], [{ year: '2025', form: 'W-2', jurisdiction: 'Federal', amount: 10, label: 'Wages', asOf: '' }]))).toBe(true);
});

test('the years of the pay and the W-2s, the newest first, each once', () => {
  const w2 = [{ year: '2024', form: 'W-2', jurisdiction: 'Federal', amount: 10, label: 'Wages', asOf: '' }, { year: '2025', form: 'W-2', jurisdiction: 'NJ', amount: 9, label: 'Wages', asOf: '' }];
  expect(payYears(store([year('2025', {}), year('2026', {})], w2))).toEqual(['2026', '2025', '2024']);
  expect(payYears(null)).toEqual([]);
});

test('the pay card of a year: wages like box 1 and 16, the taxes by kind, the 401(k) lines, totals from cents', () => {
  const taxes = { 'Federal Income Tax': 0.2, 'Social Security Tax': 0.2, 'Medicare Tax': 0.1, 'NJ State Income Tax': 0.3, 'NJ SUI Tax': 0.05, 'Zero Tax': 0 };
  const y = { ...year('2026', taxes), federalTax: 0.2, socialSecurityTax: 0.2, medicareTax: 0.1, stateTax: 0.3, stateUnemploymentTax: 0.05 };
  const v = payView(store([y]), '2026');
  // 1000.10 - 100.20 - 20.40 = 879.50 (box 1); 1000.10 - 100.20 = 899.90 (box 16): New Jersey taxes the other pre-tax money
  expect(v.wages).toEqual([{ key: 'wages', amount: 1000.1 }, { key: 'federalWages', amount: 879.5 }, { key: 'njWages', amount: 899.9 }]);
  // the four main taxes always, the New Jersey payroll taxes and the rest only when not zero; each with its ADP lines
  expect(v.taxes).toEqual([
    { key: 'federalTax', amount: 0.2, names: ['Federal Income Tax'], share: 23.53, lines: [{ name: 'Federal Income Tax', amount: 0.2 }] },
    { key: 'socialSecurityTax', amount: 0.2, names: ['Social Security Tax'], share: 23.53, lines: [{ name: 'Social Security Tax', amount: 0.2 }] },
    { key: 'medicareTax', amount: 0.1, names: ['Medicare Tax'], share: 11.76, lines: [{ name: 'Medicare Tax', amount: 0.1 }] },
    { key: 'stateTax', amount: 0.3, names: ['NJ State Income Tax'], share: 35.29, lines: [{ name: 'NJ State Income Tax', amount: 0.3 }] },
    { key: 'stateUnemploymentTax', amount: 0.05, names: ['NJ SUI Tax'], share: 5.88, lines: [{ name: 'NJ SUI Tax', amount: 0.05 }] },
  ]);
  // 0.2 + 0.2 + 0.1 + 0.3 + 0.05 in floats is 0.8500000000000001
  expect(v.taxTotal).toBe(0.85);
  expect(v.adpTaxTotal).toBe(0.85);
  expect(v.deductions).toEqual([{ key: 'pretax401k', amount: 100.2, share: 58.63 }, { key: 'roth401k', amount: 50.3, share: 29.43 }, { key: 'otherPretax', amount: 20.4, share: 11.94 }]);
  expect(v.retirementTotal).toBe(170.9);
  expect(sumUsd([0.1, 0.2])).toBe(0.3);
});

test('a year with no taxes keeps the four main lines at zero; an unnamed tax goes to Other taxes', () => {
  const v = payView(store([{ ...year('2026', { 'Local Tax': 1.5 }), otherTaxes: 1.5 }]), '2026');
  expect(v.taxes.map((x) => [x.key, x.amount, x.names])).toEqual([['federalTax', 0, []], ['socialSecurityTax', 0, []], ['medicareTax', 0, []], ['stateTax', 0, []], ['otherTaxes', 1.5, ['Local Tax']]]);
  expect([v.taxTotal, v.adpTaxTotal]).toEqual([1.5, 1.5]);
  // the same words as the script's columns: a disability line is SDI, not state income
  expect(taxNamesOf({ 'NJ SDI': 1, 'NJ State Income Tax': 2, 'NJ FLI': 3 }, 'stateDisabilityTax')).toEqual(['NJ SDI']);
  expect(taxNamesOf({ 'NJ SDI': 1, 'NJ State Income Tax': 2, 'NJ FLI': 3 }, 'familyLeaveTax')).toEqual(['NJ FLI']);
});

test('every ADP line of a kind with its amount, the share of the kind', () => {
  const v = payView(store([{ ...year('2026', { 'Federal Income Tax': 90, 'Federal Addl Tax': 10, 'City Wage Tax': 3, 'Local Tax': 2 }), federalTax: 100, otherTaxes: 5 }]), '2026');
  const of = (key: string) => v.taxes.find((x) => x.key === key)!;
  expect([of('federalTax').share, of('federalTax').lines]).toEqual([95.24, [{ name: 'Federal Addl Tax', amount: 10 }, { name: 'Federal Income Tax', amount: 90 }]]);
  expect([of('otherTaxes').share, of('otherTaxes').lines]).toEqual([4.76, [{ name: 'City Wage Tax', amount: 3 }, { name: 'Local Tax', amount: 2 }]]);
});

test('the additional withholding of the tracked years only', () => {
  const v = payView(SIX_STORE, '2026');
  expect(v.extra.map((x) => [x.key, x.kind, x.amount])).toEqual([['federalTax', 'estimate', 375], ['stateTax', 'estimate', 0]]);
  expect(v.periodsOk).toBe(true);
  const three = { ...SIX_STORE, years: ['2026', '2025', '2024'].map((y) => ({ ...SIX_YEAR, year: y })) };
  expect([payView(three, '2024').extra, payView(three, '2024').periodsOk]).toEqual([[], null]);
  expect(payView(three, '2025').extra.map((x) => x.kind)).toEqual(['reading', 'reading']);
});

test('federal and New Jersey wages from cents', () => {
  expect(federalWages({ wages: 0.3, pretax401k: 0.1, otherPretax: 0.1 })).toBe(0.1);
  expect(njWages({ wages: 0.3, pretax401k: 0.1 })).toBe(0.2);
});

test('a year with no statement: no lines, the W-2s of that year only', () => {
  const v = payView(store([year('2026', {})], [{ year: '2025', form: 'W-2', jurisdiction: 'Federal', amount: 10, label: 'Wages', asOf: '' }]), '2025');
  expect([v.pay, v.wages, v.taxes, v.taxTotal, v.deductions, v.w2.map((w) => w.year)]).toEqual([null, [], [], 0, [], ['2025']]);
});
