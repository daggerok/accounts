/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { REALIZED_STORE } from '../../shared/fixtures/realized-store';
import type { Account } from '../../shared/model';
import type { Txn } from '../../shared/transactions';
import { realizedFirst, realizedView } from './realized-view';
import { periodIncome, type PeriodIncomeKey } from './tax-income';
import { scaleRange, type ScalePeriod } from './tax-periods';

// made-up accounts and amounts only
const TODAY = '2026-12-24';
const demo: Account = { number: 'X00001111', name: 'Demo', group: 'Investment', type: 'Brokerage', asOf: '2026-12-01T00:00:00Z' };
const roth: Account = { number: 'X00002222', name: 'Demo ROTH IRA', group: 'Retirement', type: 'ROTH IRA', asOf: '2026-12-01T00:00:00Z' };
const paid = (date: string, net: number, desc = 'DIVIDEND RECEIVED', qualified?: 'yes' | 'no'): Txn => ({ account: demo.number, date, mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'AAAA', qty: 0, net, desc, cancelled: false, ...(qualified ? { qualified } : {}) });
const ROWS = [paid('2026-12-20', 10, undefined, 'no'), paid('2026-12-17', 2, 'SHORT-TERM CAP GAIN DEMO'), paid('2026-12-16', 5, 'LONG-TERM CAP GAIN DEMO'), paid('2026-12-15', 3, 'INTEREST EARNED'), paid('2026-12-10', 40, undefined, 'yes'), paid('2026-11-02', 100)];

const income = (period: ScalePeriod, rows: Txn[] | undefined = ROWS, accounts = [demo, roth], first = realizedFirst(REALIZED_STORE, accounts, '2026')) => {
  const { from, to } = scaleRange(period, '2026', TODAY);
  const v = periodIncome(rows, realizedView(REALIZED_STORE, accounts, '2026', period, TODAY), first, accounts, from, to);
  return { ...v, of: (key: PeriodIncomeKey) => v.rows.find((r) => r.key === key)?.total };
};

test('a month: a short-term distribution counts as non-qualified, a yearly box has no number', () => {
  const m = income('MTD');
  expect(m.columns).toEqual([demo]);
  expect((['ordinaryDividends', 'qualified', 'nonQualified', 'capGainDistributions', 'interest'] as const).map(m.of)).toEqual([52, 40, 12, 5, 3]);
  expect(m.rows.some((r) => r.key === 'unmarked')).toBe(false);
  (['foreignTax', 'withheld', 'treasuryInterest', 'otherOrdinary', 'marginInterest', 'section199a'] as const).forEach((k) => expect(m.of(k)).toBeNull());
  expect([m.of('shortTerm'), m.of('longTerm')]).toEqual([10.5, 20]);
  const w = income('1W');
  expect((['ordinaryDividends', 'qualified', 'nonQualified', 'interest'] as const).map(w.of)).toEqual([10, 0, 10, 0]);
});

test('a dividend not marked yet has a line of its own, in the ordinary dividends', () => {
  const v = income('2M');
  expect((['ordinaryDividends', 'qualified', 'nonQualified', 'unmarked'] as const).map(v.of)).toEqual([152, 40, 12, 100]);
  expect(v.rows.findIndex((r) => r.key === 'unmarked')).toBe(v.rows.findIndex((r) => r.key === 'nonQualified') + 1);
});

test('the realized lines need the closed positions of the whole period; All takes what is read', () => {
  expect([income('1Y').of('shortTerm'), income('1Y').of('longTerm')]).toEqual([null, null]); // read from 2026-01-01
  expect(income('MTD', ROWS, [demo], null).of('longTerm')).toBeNull();
  expect([income('All').of('shortTerm'), income('All').of('longTerm')]).toEqual([5.5, 20]);
});

test('a Roth has no column; no transactions: nothing read and no lines', () => {
  const r = income('MTD', ROWS.map((x) => ({ ...x, account: roth.number })), [roth]);
  expect([r.columns, r.read, r.rows]).toEqual([[], false, []]);
  const none = income('MTD', []);
  expect([none.read, none.rows]).toEqual([false, []]);
  expect(periodIncome(undefined, realizedView(null, [demo], '2026', 'MTD', TODAY), null, [demo], '2026-12-01', TODAY).read).toBe(false);
});
