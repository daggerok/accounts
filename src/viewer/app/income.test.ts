/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { ROWS, SIDEBAR } from '../../shared/fixtures/grid';
import type { Account, Position } from '../../shared/model';
import { buildDataset } from '../../shared/parse';
import { addMonths } from '../../shared/dates';
import { positionsIn } from './derive';
import { periodBounds } from './dividends';
import { incomeFacts, incomeIn, incomeMedian, median } from './income';

const ds = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: 't' });

const acct = (number: string, extra: Partial<Account> = {}): Account => ({ number, name: number, group: 'G', asOf: 't', ...extra });

test('income of the month and the quarter from pay dates stepped by the frequency', () => {
  const ps = positionsIn(ds, ds.accounts); // AAAA: quarterly, 0.25 a share, 2.5 shares, pays 2027-01-05
  expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
  expect(periodBounds('2026-11-24')).toEqual({ month: ['2026-11-01', '2026-11-30'], quarter: ['2026-10-01', '2026-12-31'], year: ['2026-01-01', '2026-12-31'] });
  expect(incomeIn(ps, '2026-10-01', '2026-12-31', '2026-11-24')).toEqual({ paid: 0.63, coming: 0, total: 0.63 }); // Oct 5, paid
  expect(incomeIn(ps, '2027-01-01', '2027-03-31', '2026-11-24')).toEqual({ paid: 0, coming: 0.63, total: 0.63 });
  expect(incomeIn(ps, '2026-11-01', '2026-11-30', '2026-11-24').total).toBe(0);
});

test('incomeIn steps the pay date by the frequency; no frequency counts the pay date only', () => {
  const pos = (extra: Partial<Position>): Position => ({ account: 'A', kind: 'position', symbol: 'X', description: '', dividendAmount: 1, quantity: 2, payDate: '2026-11-15', fields: {}, ...extra });
  expect(incomeIn([pos({ paymentFrequency: 'Monthly' })], '2026-01-01', '2026-12-31', '2026-11-24')).toEqual({ paid: 22, coming: 2, total: 24 });
  expect(incomeIn([pos({})], '2026-01-01', '2026-12-31', '2026-11-24')).toEqual({ paid: 2, coming: 0, total: 2 });
});

test('income facts: received from the transactions, planned adds what still comes; unknown until every account is read', () => {
  const ps = positionsIn(ds, ds.accounts); // AAAA pays 0.25 a share quarterly on 2027-01-05, 2.5 shares
  const row = (account: string, date: string, net: number, symbol = 'AAAA') => ({ account, date, mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol, qty: 0, net, desc: '', cancelled: false });
  const accts = ds.accounts;
  const synced = Object.fromEntries(accts.map((a) => [a.number, '2026-11-24']));
  const store = { version: 1 as const, at: 'x', synced, rows: [row(accts[0]!.number, '2026-10-05', 0.62), row(accts[0]!.number, '2026-12-01', 99)] };
  const q = incomeFacts(store, accts, ps, 'all', '2026-10-01', '2026-12-31', '2026-11-24');
  expect({ ...q, tax: undefined }).toEqual({ received: 0.62, coming: 0, planned: 0.62, tax: undefined }); // the December row is after today
  expect(q.tax ? q.tax.free + q.tax.deferred + q.tax.qualified + q.tax.ordinary + q.tax.interest + q.tax.unmarked : null).toBe(0.62); // every received cent in one tax part
  const next = incomeFacts(store, accts, ps, 'all', '2027-01-01', '2027-03-31', '2026-11-24');
  expect(next.coming).toBe(0.63);
  expect(incomeFacts({ ...store, synced: {} }, accts, ps, 'all', '2026-10-01', '2026-12-31', '2026-11-24')).toEqual({ received: null, coming: 0, planned: 0.63, tax: null }); // the October payment at today's shares
  expect(incomeFacts(null, accts, ps, 'all', '2026-10-01', '2026-12-31', '2026-11-24').received).toBeNull();
  expect(incomeFacts(store, accts, ps, 'fund', '2026-10-01', '2026-12-31', '2026-11-24').received).toBe(0); // AAAA is not held as an ETF
});

test('median of a month, quarter or year: the periods from the one of the first payment to the last one that is over', () => {
  const acct = { number: 'A1', name: 'Demo', group: 'Investment', asOf: '' };
  const late = { number: 'A2', name: 'Late', group: 'Investment', asOf: '' };
  const row = (account: string, date: string, net: number) => ({ account, date, mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'KO', qty: 0, net, desc: '', cancelled: false });
  const store = (rows: ReturnType<typeof row>[]) => ({ version: 1 as const, at: 'x', synced: { A1: '2026-12-02', A2: '2026-12-02' }, rows });
  const s = store([row('A1', '2025-11-01', 50), row('A1', '2026-03-01', 999)]);
  // the year: 2025 counts already (owner: "include 1 full year for 2025 already"); this year does not
  expect(incomeMedian(s, [acct], [], 'all', '2026-12-02', 'Y')).toEqual({ usd: 50, from: '2025', to: '2025', n: 1 });
  // on 2027-01-01 two years: the median of two is their mean
  expect(incomeMedian(store([row('A1', '2025-11-01', 50), row('A1', '2026-03-01', 150)]), [acct], [], 'all', '2027-01-01', 'Y')).toEqual({ usd: 100, from: '2025', to: '2026', n: 2 });
  // three years: the middle one, a small first year does not pull it
  expect(incomeMedian(store([row('A1', '2023-12-01', 5), row('A1', '2024-06-01', 300), row('A2', '2025-06-01', 200)]), [acct, late], [], 'all', '2026-12-02', 'Y')).toEqual({ usd: 200, from: '2023', to: '2025', n: 3 });
  // quarters Q4 2025 to Q3 2026: 50, 999, 0, 0 -> (0 + 50) / 2
  expect(incomeMedian(s, [acct], [], 'all', '2026-12-02', 'Q')).toEqual({ usd: 25, from: 'Q4 2025', to: 'Q3 2026', n: 4 });
  // months Nov 2025 to Nov 2026: 13 months, 11 of them empty -> 0
  expect(incomeMedian(s, [acct], [], 'all', '2026-12-02', 'M')).toEqual({ usd: 0, from: 'Nov 2025', to: 'Nov 2026', n: 13 });
  // the first payment in the current period: none; nothing read yet: none
  expect(incomeMedian(store([row('A1', '2026-12-01', 50)]), [acct], [], 'all', '2026-12-02', 'M')).toBeNull();
  expect(incomeMedian({ ...s, synced: {} }, [acct], [], 'all', '2026-12-02', 'Y')).toBeNull();
  expect([median([3, 1, 2]), median([1, 4]), median([1.005, 2])]).toEqual([2, 2.5, 1.5]);
});
