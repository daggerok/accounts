/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { combine, periodGain, type Period } from '../../shared/history';
import type { Txn } from '../../shared/transactions';
import { isFlow, isShareTransfer } from './invested';
import { fidelityFacts, fidelityFlows, fidelityPnl, headPeriods, paidIn, returnFacts, estimateFacts, periodPnl } from './pnl';

const ALL: Period[] = ['1D', 'MTD', '1M', '3M', '10M', 'YTD', '11M', '1Y', '2Y', 'All'];

test('the longest first: All, YTD and the chosen period, each once', () => {
  expect(headPeriods('3M', ALL)).toEqual(['All', 'YTD', '3M']);
  expect(headPeriods('YTD', ALL)).toEqual(['All', 'YTD']);
  expect(headPeriods('All', ALL)).toEqual(['All', 'YTD']);
  // a chosen period longer than YTD goes above it
  expect(headPeriods('2Y', ALL)).toEqual(['All', '2Y', 'YTD']);
  // in January YTD is shorter than 1M: still by length
  expect(headPeriods('1M', ['1D', 'YTD', '1M', '1Y', 'All'])).toEqual(['All', '1M', 'YTD']);
  // a series that does not reach the new year has no YTD
  expect(headPeriods('3M', ['1D', '3M', 'All'])).toEqual(['All', '3M']);
});

const txn = (account: string, date: string, cat: string, sub: string, mnemonic: string, net: number, cancelled = false): Txn =>
  ({ account, date, cat, sub, mnemonic, dir: net > 0 ? 'D' : 'W', symbol: '', qty: 0, net, desc: '', cancelled });

test('money in and out: deposits and transfers, not dividends, buys or cancelled rows', () => {
  expect(isFlow(txn('A', '2026-01-02', 'X2', 'DP', 'ETF', 100))).toBe(true);
  expect(isFlow(txn('A', '2026-01-02', 'X1', 'OC', 'TFR', -50))).toBe(true);
  expect(isFlow(txn('A', '2026-01-02', 'X2', 'DP', 'ETF', 100, true))).toBe(false);
  expect(isFlow(txn('A', '2026-01-02', 'DV', 'VP', 'DIV', 5))).toBe(false);
  expect(isFlow(txn('A', '2026-01-02', 'IA', 'BY', 'BOT', -90))).toBe(false);
});

test('a new account is money put in, not a gain; a transfer between shown accounts cancels out', () => {
  // made-up: A from Jan with 1000, B opens in March with 5000 moved from outside, then A sends B 200
  const history = {
    A: [{ date: '2026-01-02', value: 1000 }, { date: '2026-03-02', value: 1050 }, { date: '2026-04-01', value: 860 }],
    B: [{ date: '2026-03-02', value: 5000 }, { date: '2026-04-01', value: 5300 }],
  };
  const rows = [
    txn('A', '2026-03-20', 'X1', 'OC', 'TFR', -200), txn('B', '2026-03-20', 'X1', 'OC', 'TFR', 200),
    txn('B', '2026-03-25', 'X2', 'DP', 'ETF', 50), txn('A', '2026-03-10', 'DV', 'VP', 'DIV', 10),
    txn('B', '2026-03-02', 'X2', 'DP', 'ETF', 5000), // the deposit that opened B, on its first day: in its opening already
  ];
  const both = combine(history, ['A', 'B']);
  const flows = fidelityFlows(history, ['A', 'B'], rows);
  // All: 6160 now, 1000 + 5000 opened, 50 deposited: 110 earned
  expect(periodGain(both, flows, 'All')!.change).toBe(110);
  // A alone: its 200 sent away is money out, not a loss: 860 - 1000 + 200 = 60
  expect(periodGain(history.A, fidelityFlows(history, ['A'], rows), 'All')!.change).toBe(60);
});

test('Total return, Dividends and Growth', () => {
  expect(returnFacts({ change: 110, pct: 2 }, 30)).toEqual({ total: 110, pct: 2, dividends: 30, growth: 80 });
  expect(returnFacts({ change: 110, pct: 2 }, null)).toEqual({ total: 110, pct: 2, dividends: null, growth: null });
  expect(returnFacts(null, 30)).toEqual({ total: null, pct: null, dividends: 30, growth: null });
});

test('paid in: dividends and interest of the shown accounts, only once each one was read', () => {
  const rows = [txn('A', '2026-02-01', 'DV', 'VP', 'DIV', 12), txn('B', '2026-02-01', 'DV', 'VP', 'DIV', 7), txn('A', '2026-02-02', 'X2', 'DP', 'ETF', 100)];
  const store = { version: 1 as const, at: '', synced: { A: '2026-11-30' }, rows };
  expect(paidIn(store, ['A'], '2026-11-30')).toBe(12);
  expect(paidIn(store, ['A', 'B'], '2026-11-30')).toBeNull(); // B not read yet
  expect(paidIn(null, ['A'], '2026-11-30')).toBeNull();
});

test('IRA contributions are money in; shares moved in from another broker count at the day balance change', () => {
  expect(isFlow(txn('A', '2026-01-02', 'IA', 'OC', 'CYC', 7500))).toBe(true);
  expect(isFlow(txn('A', '2026-01-02', 'IA', 'OC', 'PYC', 7000))).toBe(true);
  expect(isFlow(txn('A', '2026-01-02', 'IA', 'OC', 'DIV', 0))).toBe(false);
  const shares = (date: string, qty: number): Txn => ({ ...txn('A', date, 'ZZ', 'BY', 'TFR', 0), qty, symbol: 'X' });
  expect(isShareTransfer(shares('2026-03-02', 10))).toBe(true);
  expect(isShareTransfer({ ...shares('2026-03-02', 10), net: -5 })).toBe(false);
  // made-up: A starts at 1000; on Mar 2 shares come in and 400 cash is deposited, the balance goes to 4400; then +100
  const history = { A: [{ date: '2026-02-27', value: 1000 }, { date: '2026-03-02', value: 4400 }, { date: '2026-04-01', value: 4500 }] };
  const rows = [shares('2026-03-02', 10), shares('2026-03-02', 5), txn('A', '2026-03-02', 'X2', 'DP', 'ETF', 400), txn('A', '2026-03-10', 'IA', 'OC', 'CYC', 0)];
  const flows = fidelityFlows(history, ['A'], rows);
  // the opening 1000, the deposit 400, the shares 4400 - 1000 - 400 = 3000 (one flow for the day, not one per row)
  expect(flows.map((f) => f.net).sort((a, b) => a - b)).toEqual([0, 400, 1000, 3000]);
  expect(periodGain(history.A, flows, 'All')!.change).toBe(100);
});

test("Fidelity's own results win for its periods; the others and a missing read keep the estimate", () => {
  // made-up flows of one account
  const f = (gain: number, div: number) => ({ start: '2026-01-01', end: '2026-11-27', begin: 1000, endBalance: 2000, deposits: 900, withdrawals: 0, dividends: div, interest: 2, fees: 0, market: gain - div, gain });
  const perf = { asOf: '2026-11-27', accounts: { A: { YTD: f(100, 10), LIFE: f(150, 20) } } };
  const pnl = fidelityPnl(perf, ['A']);
  expect(pnl('YTD')!.change).toBe(100);
  expect(pnl('All')!.change).toBe(150); // All = Fidelity's life of the account
  expect(pnl('3M')).toBeNull(); // not read
  expect(pnl('2W')).toBeNull(); // a period Fidelity does not have
  expect(fidelityFacts(perf, ['A'])).toEqual({ total: 150, pct: (150 / 1900) * 100, dividends: 22, growth: 128 });
  expect(fidelityFacts(undefined, ['A'])).toBeNull();
  expect(fidelityFacts(perf, ['A', 'B'])).toBeNull(); // an account without its results
});

test('periodPnl: the site\'s own number always, the estimate only with the transactions read', () => {
  const series = [{ date: '2026-01-02', value: 1000 }, { date: '2026-02-02', value: 1500 }];
  const flows = [{ date: '2026-01-02', net: 1000 }];
  const own = () => ({ change: 7, pct: 1 });
  expect(periodPnl(series, flows, 'All', own, false)).toEqual({ change: 7, pct: 1, own: true });
  expect(periodPnl(series, flows, 'All', undefined, false)).toEqual({ missing: 'transactions' });
  expect(periodPnl(series, flows, 'All', undefined, true)).toMatchObject({ change: 500, own: false });
  expect(periodPnl([series[0]!], flows, 'All', undefined, false)).toBeNull();
  expect(estimateFacts(series, flows, false, null)).toEqual({ total: null, pct: null, dividends: null, growth: null });
  expect(estimateFacts(series, flows, true, 20)).toMatchObject({ total: 500, growth: 480 });
});
