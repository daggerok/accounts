/// <reference types="bun" />
/// <reference lib="esnext" />
// The ADP Workforce pay under the scope tree: the Work leaf, its years, the lines of the pay card. Made-up amounts only
import { expect, test } from 'bun:test';
import type { PayYear, WorkforceStore } from '../../shared/adp/workforce';
import { hasPay, payView, payYears, sumUsd } from './pay-taxes';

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

test('the pay card of a year: the money lines in statement order, each tax the largest first, the total from cents', () => {
  const v = payView(store([year('2026', { 'Medicare Tax': 0.1, 'Federal Income Tax': 0.2, 'Social Security Tax': 0.2, 'Zero Tax': 0 })]), '2026');
  expect(v.money).toEqual([{ key: 'wages', amount: 1000.1 }, { key: 'pretax401k', amount: 100.2 }, { key: 'roth401k', amount: 50.3 }, { key: 'otherPretax', amount: 20.4 }]);
  // equal amounts by name; a zero line is left out
  expect(v.taxes.map((x) => x.name)).toEqual(['Federal Income Tax', 'Social Security Tax', 'Medicare Tax']);
  // 0.2 + 0.2 + 0.1 in floats is 0.5000000000000001
  expect(v.taxTotal).toBe(0.5);
  expect(sumUsd([0.1, 0.2])).toBe(0.3);
});

test('a year with no statement: no lines, the W-2s of that year only', () => {
  const v = payView(store([year('2026', {})], [{ year: '2025', form: 'W-2', jurisdiction: 'Federal', amount: 10, label: 'Wages', asOf: '' }]), '2025');
  expect([v.pay, v.money, v.taxes, v.taxTotal, v.w2.map((w) => w.year)]).toEqual([null, [], [], 0, ['2025']]);
});
