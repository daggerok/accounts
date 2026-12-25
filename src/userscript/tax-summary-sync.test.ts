/// <reference types="bun" />
/// <reference lib="esnext" />
// One run of the tax summary reads against a made-up Fidelity: made-up accounts and amounts only
import { expect, test } from 'bun:test';
import { TAX_SUMMARY_URL } from '../shared/tax-summary';
import { readTaxSummary } from './tax-summary-sync';

const MINE = [{ number: 'X1' }, { number: 'X2' }];
const PAY = ['2026', '2025', '2024', '2023'];
const DAY = '2026-12-24';
const answer = (year: number, numbers: string[]) => ({ data: { getTaxInfoSummary: { taxActivitySummary: { taxYear: String(year), acctDetails: numbers.map((acctNum) => ({
  acctNum, asOfDate: '2026-12-24', taxIncomeSummary: [{ formType: '1099-DIV', boxNumber: '1A', recordType: 'A', transactionAmount: year === 2026 ? '10.00' : '0.00' }], gainLossSummary: { shortTermNet: null, longTermNet: null } })) } } } });
/** answers by year: account numbers, or an error; every asked year is kept */
const site = (by: Record<number, string[] | Error | unknown>) => {
  const asked: number[] = [];
  const post = async (url: string, body: unknown): Promise<unknown> => {
    expect(url).toBe(TAX_SUMMARY_URL);
    const year = (body as { taxYear: number }).taxYear;
    asked.push(year);
    const a = by[year];
    if (a instanceof Error) throw a;
    return Array.isArray(a) ? answer(year, a as string[]) : a;
  };
  return { asked, post };
};

test('the current year first, then each past year of ADP once; the next run asks the current year alone', async () => {
  const s = site({ 2026: ['X1', 'X2'], 2025: ['X1', 'X2'], 2024: ['X1', 'X2'], 2023: ['X1', 'X2'] });
  const run = await readTaxSummary(undefined, MINE, PAY, {}, DAY, s.post);
  expect(s.asked).toEqual([2026, 2023, 2024, 2025]);
  expect([run.years, run.failed, run.asked, run.n]).toEqual([[2023, 2024, 2025, 2026], [], {}, 2]);
  expect(run.summary!.years['2023']!.X1).toEqual({ asOf: '2026-12-24', boxes: { '1099-DIV 1A': 0 }, shortTerm: null, longTerm: null });
  const again = site({ 2026: ['X1', 'X2'] });
  await readTaxSummary(run.summary, MINE, PAY, run.asked, DAY, again.post);
  expect(again.asked).toEqual([2026]);
});

test('a past year with no account in the answer is marked, not stored as zeros, and not asked again', async () => {
  const s = site({ 2026: ['X1', 'X2'], 2025: ['X1'], 2024: [], 2023: answer(2026, ['X1', 'X2']) });
  const run = await readTaxSummary(undefined, MINE, PAY, {}, DAY, s.post);
  expect(Object.keys(run.summary!.years).sort()).toEqual(['2025', '2026']);
  expect(run.asked).toEqual({ '2023': ['X1', 'X2'], '2024': ['X1', 'X2'], '2025': ['X2'] });
  const again = site({ 2026: ['X1', 'X2'] });
  await readTaxSummary(run.summary, MINE, PAY, run.asked, DAY, again.post);
  expect(again.asked).toEqual([2026]);
});

test('a past year that fails stops nothing and is asked again; the current year must answer', async () => {
  const s = site({ 2026: ['X1', 'X2'], 2025: ['X1', 'X2'], 2024: new Error('503'), 2023: { data: null } });
  const run = await readTaxSummary(undefined, MINE, PAY, {}, DAY, s.post);
  expect([run.years, run.failed, run.asked]).toEqual([[2025, 2026], [2023, 2024], {}]);
  const next = site({ 2026: ['X1', 'X2'], 2024: ['X1', 'X2'], 2023: ['X1', 'X2'] });
  await readTaxSummary(run.summary, MINE, PAY, run.asked, DAY, next.post);
  expect(next.asked).toEqual([2026, 2023, 2024]);
  await expect(readTaxSummary(undefined, MINE, PAY, {}, DAY, site({ 2026: [] }).post)).rejects.toThrow('the answer of 2026 named no account');
});
