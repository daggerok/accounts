/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TAX_SUMMARY_URL, cleanTaxSummary, cleanTaxYearsAsked, parseTaxSummary, pastTaxYears, taxSummaryDue, taxSummaryFromRows, taxSummaryRequest, taxSummaryRows, taxYearsToRead, withTaxYear, type TaxSummary } from './tax-summary';

// the shape of Fidelity's answer with made-up accounts and amounts: 38 box rows an account, the total rows, texts
const ANSWER: unknown = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'tax-summary.json'), 'utf8'));

test('the request of the Tax Info YTD page: every account in one body, the year, the gains asked for', () => {
  expect(TAX_SUMMARY_URL).toBe('/ftgw/digital/api-ytd-tax-info/api/tax-info-summary/v1');
  expect(taxSummaryRequest([{ number: 'X10000001' }, { number: 'X10000002' }], 2026)).toEqual({ returnGainLoss: true, acctDetails: [{ acctNum: 'X10000001' }, { acctNum: 'X10000002' }], taxYear: 2026 });
});

test('the boxes with a number, zeros kept; texts and total rows left out; the gains, a missing one null', () => {
  const s = parseTaxSummary(ANSWER);
  expect(s.year).toBe('2026');
  expect(Object.keys(s.accounts)).toEqual(['X10000001', 'X10000002']);
  const one = s.accounts.X10000001!;
  expect(one.asOf).toBe('2026-12-03');
  // 38 box rows: "Various" (1099-DIV 8) and "N/A" (1099-INT 7) are not numbers
  expect(Object.keys(one.boxes).length).toBe(36);
  expect(one.boxes['1099-DIV 1A']).toBe(125.4);
  expect(one.boxes['1099-DIV 1B']).toBe(100);
  expect(one.boxes['1099-DIV 1C']).toBe(25.4);
  expect(one.boxes['1099-OIF 3']).toBe(1.25);
  expect(one.boxes['1099-DIV 13']).toBe(0);
  expect('1099-DIV 8' in one.boxes).toBe(false);
  expect('1099-INT 7' in one.boxes).toBe(false);
  // the total rows (no recordType, no box) never show up as a box
  expect(Object.keys(one.boxes).some((k) => k.startsWith('-') || k.endsWith(' '))).toBe(false);
  expect(one.shortTerm).toBeNull();
  expect(one.longTerm).toBeNull();
  const two = s.accounts.X10000002!;
  expect(two.boxes['1099-DIV 1A']).toBe(1050); // "1,050.00"
  expect(two.shortTerm).toBe(12.34);
  expect(two.longTerm).toBeNull();
});

test('a blank amount, a row of another record type and an account without a number are left out', () => {
  const s = parseTaxSummary({ data: { getTaxInfoSummary: { taxActivitySummary: { taxYear: 2025, acctDetails: [
    { acctNum: 'X1', asOfDate: '12/31/2025', taxIncomeSummary: [{ formType: '1099-DIV', boxNumber: '1A', recordType: 'A', transactionAmount: '' }, { formType: '1099-DIV', boxNumber: '1B', recordType: 'B', transactionAmount: '5' }, { formType: '1099-INT', boxNumber: '1', recordType: 'A', transactionAmount: 7 }], gainLossSummary: null },
    { asOfDate: '2025-12-31', taxIncomeSummary: [] },
  ] } } } });
  expect(s).toEqual({ year: '2025', accounts: { X1: { asOf: '2025-12-31', boxes: { '1099-INT 1': 7 }, shortTerm: null, longTerm: null } } });
});

test('an answer without the accounts list throws (Fidelity changed it)', () => {
  expect(() => parseTaxSummary({ data: { getTaxInfoSummary: { taxActivitySummary: {} } } })).toThrow('no acctDetails');
  expect(() => parseTaxSummary(null)).toThrow('no acctDetails');
});

test('the year before is read too from January 1 to April 15', () => {
  expect(taxYearsToRead('2027-01-02')).toEqual([2026, 2027]);
  expect(taxYearsToRead('2027-04-15')).toEqual([2026, 2027]);
  expect(taxYearsToRead('2027-04-16')).toEqual([2027]);
  expect(taxYearsToRead('2026-12-03')).toEqual([2026]);
});

test('a read replaces the accounts it read in that year, the rest stays', () => {
  const ytd = (n: number) => ({ asOf: '2026-12-01', boxes: { '1099-DIV 1A': n }, shortTerm: null, longTerm: null });
  const old: TaxSummary = { years: { '2025': { X1: ytd(1) }, '2026': { X1: ytd(2), X2: ytd(3) } } };
  const next = withTaxYear(old, '2026', { X1: ytd(20) });
  expect(next.years['2026']).toEqual({ X1: ytd(20), X2: ytd(3) });
  expect(next.years['2025']).toEqual({ X1: ytd(1) });
  expect(old.years['2026']!.X1).toEqual(ytd(2)); // the old copy is not changed
  expect(withTaxYear(undefined, '2026', { X1: ytd(5) })).toEqual({ years: { '2026': { X1: ytd(5) } } });
});

test('due: never read; a Positions read after it; an hour after it; never within 5 minutes', () => {
  const t = Date.parse('2026-12-03T15:00:00Z');
  const min = 60_000;
  expect(taxSummaryDue(null, null, t)).toBe(true);
  expect(taxSummaryDue(null, t, t)).toBe(true);
  expect(taxSummaryDue(t - 10 * min, t - 20 * min, t)).toBe(false); // the grid was read before it
  expect(taxSummaryDue(t - 10 * min, t - 2 * min, t)).toBe(true); // the grid was read after it
  expect(taxSummaryDue(t - 4 * min, t - 1 * min, t)).toBe(false); // too soon after the last read
  expect(taxSummaryDue(t - 59 * min, null, t)).toBe(false);
  expect(taxSummaryDue(t - 60 * min, null, t)).toBe(true);
});

test('the sheet rows and back: one row a box, the gains as gain-loss, a null gain no row', () => {
  const s: TaxSummary = { years: { '2026': withTaxYear(undefined, '2026', parseTaxSummary(ANSWER).accounts).years['2026']! } };
  const rows = taxSummaryRows(s);
  expect(rows.length).toBe(36 + 36 + 1);
  expect(rows[0]).toEqual({ account: 'X10000001', year: '2026', form: '1099-DIV', box: '1A', amount: 125.4, asOf: '2026-12-03' });
  expect(rows.filter((r) => r.form === 'gain-loss')).toEqual([{ account: 'X10000002', year: '2026', form: 'gain-loss', box: 'short-term', amount: 12.34, asOf: '2026-12-03' }]);
  expect(taxSummaryFromRows(rows)).toEqual(s);
  expect(taxSummaryFromRows([])).toBeUndefined();
  const both: TaxSummary = { years: { '2025': { X1: { asOf: '2025-12-31', boxes: { '1099-INT 1': 0 }, shortTerm: -1.5, longTerm: 2 } } } };
  expect(taxSummaryFromRows(taxSummaryRows(both))).toEqual(both);
});

test('a stored copy is checked', () => {
  expect(cleanTaxSummary({ years: { '2026': {} } })).toEqual({ years: { '2026': {} } });
  expect(cleanTaxSummary({ years: [] })).toBeUndefined();
  expect(cleanTaxSummary({ years: { '2026': 'x' } })).toBeUndefined();
  expect(cleanTaxSummary('junk')).toBeUndefined();
  expect(cleanTaxSummary(undefined)).toBeUndefined();
});

test('the past years follow ADP, each once: not stored for some account and not marked as answered with nothing', () => {
  const none = { asOf: '2026-12-24', boxes: { '1099-DIV 1A': 0 }, shortTerm: null, longTerm: null };
  const two = [{ number: 'X1' }, { number: 'X2' }];
  const pay = ['2026', '2025', '2024', '2023', '2024', 'junk'];
  expect(pastTaxYears('2026-12-24', pay, undefined, {}, two)).toEqual([2023, 2024, 2025]);
  expect(pastTaxYears('2026-12-24', [], undefined, {}, two)).toEqual([]);
  // the filing season reads 2025 every time by itself
  expect(pastTaxYears('2026-02-01', pay, undefined, {}, two)).toEqual([2023, 2024]);
  const have: TaxSummary = { years: { '2024': { X1: none, X2: none }, '2025': { X1: none } } };
  expect(pastTaxYears('2026-12-24', pay, have, {}, two)).toEqual([2023, 2025]);
  expect(pastTaxYears('2026-12-24', pay, have, { '2023': ['X1', 'X2'], '2025': ['X2'] }, two)).toEqual([]);
  // an account opened later is asked for
  expect(pastTaxYears('2026-12-24', pay, have, { '2023': ['X1', 'X2'], '2025': ['X2'] }, two.concat({ number: 'X3' }))).toEqual([2023, 2024, 2025]);
});

test('the stored marks of the years with no answer are checked', () => {
  expect(cleanTaxYearsAsked({ '2023': ['X1', 5], x: ['X1'], '2024': 'X1' })).toEqual({ '2023': ['X1'] });
  expect([null, 'x', ['2023']].map(cleanTaxYearsAsked)).toEqual([{}, {}, {}]);
});
