/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// owner 2026-12-09 (Sheet audit 6 b, 7 b): columns nothing read are no longer written. A tab still in its old layout reads
// by column name and is laid out again by the next write; any other layout is still a 409. Made-up values only
import { expect, test } from 'bun:test';
import { SheetsClient } from './client';
import { fakeSheets, sheetState } from './fake-sheets';
import { readSets } from './sync';
import { ACCOUNTS, PERFORMANCE, UPDATES, WORKFORCE_PAY, WORKFORCE_STATEMENTS, WORKFORCE_W2 } from './tabs';
import type { PayStatement } from '../adp/workforce';
import type { PerfRow } from '../performance';

const clientOf = (fake: ReturnType<typeof fakeSheets>) => new SheetsClient({ fetch: fake.fetch, getToken: async () => 't', spreadsheetId: 'book' });
const OLD_PERF = ['account_number', 'period', 'start_date', 'end_date', 'begin_balance', 'end_balance', 'deposits', 'withdrawals', 'dividends', 'interest', 'fees', 'market_change', 'gain_loss', 'as_of'];
const OLD_ACCOUNTS = ['account_number', 'account_name', 'account_group', 'account_type', 'balance', 'today_gl', 'today_gl_pct', 'total_gl', 'total_gl_pct', 'cost_basis', 'est_annual_income', 'cash', 'pending', 'as_of'];
const perfRow = (begin: number): PerfRow => ({ account: 'X10000001', period: '1M', start: '2026-11-01', end: '2026-11-30', begin, endBalance: 120, deposits: 10, withdrawals: 5, dividends: 2, interest: 1, fees: 0, market: 12, gain: 13, asOf: '2026-11-30' });

test('each changed tab has its new header', () => {
  expect(PERFORMANCE.columns).toEqual(['account_number', 'period', 'begin_balance', 'deposits', 'withdrawals', 'dividends', 'interest', 'gain_loss']);
  expect(ACCOUNTS.columns).toEqual(OLD_ACCOUNTS.filter((c) => c !== 'est_annual_income'));
  expect(UPDATES.columns).toEqual(['data_set', 'updated_at', 'checked_at']);
  expect(WORKFORCE_PAY.columns).not.toContain('as_of');
  expect(WORKFORCE_W2.columns).toEqual(['tax_year', 'form_type', 'jurisdiction', 'amount', 'amount_label']);
});

test('fidelity_performance in the old 14 columns reads by name, and the next write lays it out in 8, notes right of it kept', async () => {
  const fake = fakeSheets();
  fake.tabs[PERFORMANCE.name] = { sheetId: 5, rows: 1000, frozen: 1, values: [OLD_PERF.concat(['my note']), ['X10000001', '1M', '2026-11-01', '2026-11-30', 100, 120, 10, 5, 2, 1, 0, 12, 13, '2026-11-30', 'keep me']] };
  const read = (await readSets(clientOf(fake), ['performance'])).performance!;
  expect(read).toEqual([{ account: 'X10000001', period: '1M', begin: 100, deposits: 10, withdrawals: 5, dividends: 2, interest: 1, gain: 13 } as PerfRow]);
  await clientOf(fake).writeAll(PERFORMANCE, [perfRow(101), { ...perfRow(50), period: '3M' as const }]);
  expect(sheetState(fake.tabs)[PERFORMANCE.name]).toEqual([
    PERFORMANCE.columns.concat(['', '', '', '', '', '', 'my note']),
    ['X10000001', '1M', 101, 10, 5, 2, 1, 13, '', '', '', '', '', '', 'keep me'],
    ['X10000001', '3M', 50, 10, 5, 2, 1, 13],
  ]);
  expect((await readSets(clientOf(fake), ['performance'])).performance!.map((r) => r.begin)).toEqual([101, 50]);
});

test('fidelity_accounts without est_annual_income: the old layout reads cash and pending from their own columns', async () => {
  const fake = fakeSheets();
  fake.tabs[ACCOUNTS.name] = { sheetId: 6, rows: 1000, frozen: 1, values: [OLD_ACCOUNTS, ['X10000001', 'Demo', 'Investment', 'Brokerage', 1000, 1, 0.1, 50, 5, 950, 30, 40, 0, '2026-12-01T00:00:00Z']] };
  const [accounts] = (await clientOf(fake).readMany([ACCOUNTS])) as [Array<Record<string, unknown>>];
  expect(accounts[0]).toMatchObject({ number: 'X10000001', costBasis: 950, cash: 40, pending: 0, asOf: '2026-12-01T00:00:00Z' });
  expect(accounts[0]!.estAnnualIncome).toBeUndefined();
  await clientOf(fake).writeAll(ACCOUNTS, [{ number: 'X10000001', name: 'Demo', group: 'Investment', balance: 1001, cash: 41, asOf: '2026-12-02T00:00:00Z' }]);
  expect(sheetState(fake.tabs)[ACCOUNTS.name]![0]).toEqual(ACCOUNTS.columns);
  expect(sheetState(fake.tabs)[ACCOUNTS.name]![1]!.length).toBeLessThanOrEqual(ACCOUNTS.columns.length);
});

test('the workforce tabs with their old as_of read fine, and the next write drops the column', async () => {
  const fake = fakeSheets();
  fake.tabs[WORKFORCE_W2.name] = { sheetId: 7, rows: 1000, frozen: 1, values: [WORKFORCE_W2.columns.concat(['as_of']), ['2025', 'W-2', 'Federal', 1000, 'Wages', '2026-01-31']] };
  expect(await clientOf(fake).readRows(WORKFORCE_W2)).toEqual([{ year: '2025', form: 'W-2', jurisdiction: 'Federal', amount: 1000, label: 'Wages' } as never]);
  await clientOf(fake).writeAll(WORKFORCE_W2, [{ year: '2025', form: 'W-2', jurisdiction: 'Federal', amount: 1000, label: 'Wages', asOf: '2026-02-01' }]);
  expect(sheetState(fake.tabs)[WORKFORCE_W2.name]).toEqual([WORKFORCE_W2.columns, ['2025', 'W-2', 'Federal', 1000, 'Wages']]);
});

test('any other layout is still a 409 for the reader and the writer, and nothing is cleared', async () => {
  const fake = fakeSheets();
  const odd = ['account_number', 'period', 'start_date', 'begin_balance', 'end_date'];
  fake.tabs[PERFORMANCE.name] = { sheetId: 5, rows: 1000, frozen: 1, values: [odd, ['X10000001', '1M', '2026-11-01', 100, '2026-11-30']] };
  await expect(clientOf(fake).readRows(PERFORMANCE)).rejects.toMatchObject({ status: 409 });
  await expect(clientOf(fake).writeAll(PERFORMANCE, [perfRow(1)])).rejects.toMatchObject({ status: 409 });
  expect(sheetState(fake.tabs)[PERFORMANCE.name]).toEqual([odd, ['X10000001', '1M', '2026-11-01', 100, '2026-11-30']]);
});

test('the pay statements without the two additional withholdings read, the next write adds the columns; a script that knows only the first six still reads the wider tab', async () => {
  const fake = fakeSheets();
  const old = { payDate: '2026-01-15', order: 0, gross: 4_000, pretax401k: 400, otherPretax: 100, taxes: { 'Federal Income Tax': 500 } };
  const six = WORKFORCE_STATEMENTS.columns.slice(0, 6);
  fake.tabs[WORKFORCE_STATEMENTS.name] = { sheetId: 8, rows: 1000, frozen: 1, values: [six, WORKFORCE_STATEMENTS.toRow(old).slice(0, 6)] };
  expect(await clientOf(fake).readRows(WORKFORCE_STATEMENTS)).toEqual([old]);
  await clientOf(fake).writeAll(WORKFORCE_STATEMENTS, [{ ...old, federalExtra: 50, stateExtra: null }]);
  expect(sheetState(fake.tabs)[WORKFORCE_STATEMENTS.name]![0]).toEqual(WORKFORCE_STATEMENTS.columns);
  expect(await clientOf(fake).readRows(WORKFORCE_STATEMENTS)).toEqual([{ ...old, federalExtra: 50 }]);
  const before = { ...WORKFORCE_STATEMENTS, columns: six, lastCol: 'F', toRow: (r: PayStatement) => WORKFORCE_STATEMENTS.toRow(r).slice(0, 6), fromRow: (row: unknown[]) => WORKFORCE_STATEMENTS.fromRow(row.slice(0, 6)) };
  expect(await clientOf(fake).readRows(before)).toEqual([old]);
});
