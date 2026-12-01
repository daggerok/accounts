/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Account, Position } from '../../shared/model';
import { activeMultiples, capOf, dividendTable, dividendsCsv } from './dividends-report';

// made-up account and positions
const A: Account = { number: 'X1', name: 'Joint', group: 'Investment', balance: 0, todayGl: 0, todayGlPct: 0, asOf: '' };
const p = (symbol: string, o: Partial<Position>): Position => ({ account: 'X1', kind: 'position', symbol, description: symbol, fields: {}, ...o }) as Position;

test('per position: the money to put in so one payment buys 0.001 share, 1x, 2x ...; shown multiples; order', () => {
  // KO: $50 a share, 4% a year, quarterly: 0.001 share costs $0.05, a payment of $0.05 needs 0.05 * 4 / 0.04 = $5 held
  // AAA: $100, 1% monthly: $0.10 a step, needs 0.1 * 12 / 0.01 = $120 held
  const ps = [
    p('KO', { distRate: 4, paymentFrequency: 'Quarterly', lastPrice: 50, currentValue: 3, costBasisTotal: 2, marketCapText: 'Large cap ($300.00B)' }),
    p('AAA', { distRate: 1, paymentFrequency: 'Monthly', lastPrice: 100, currentValue: 100, costBasisTotal: 90 }),
    p('NOD', { lastPrice: 10, currentValue: 10, costBasisTotal: 10 }), // pays nothing
    p('BIG', { distRate: 4, paymentFrequency: 'Quarterly', lastPrice: 50, currentValue: 1e9, costBasisTotal: 1 }), // every multiple reached
  ];
  const t = dividendTable(A, ps);
  expect(t.lines.map((l) => l.symbol)).toEqual(['KO', 'AAA']);
  // 1x: KO needs 5 - 3 = 2, AAA 120 - 100 = 20; both > 0, so 1x is the only multiple shown (no position at 0)
  expect(t.multiples).toEqual([1]);
  const ko = t.lines[0]!;
  expect([ko.costOfStep, ko.baseline, ko.shares, ko.diffs[0], ko.diffShares[0], ko.marketCapText]).toEqual([0.05, 2, 0.06, 2, 0.04, '300.00B']);
  expect(t.lines[1]!.diffs[0]).toBe(20);
});

test('the shown multiples: kept while some position needs one, up to the first one every position needs', () => {
  expect(activeMultiples([[0, 5, 9], [0, 0, 4]])).toEqual([1, 2]);
  expect(activeMultiples([[1, 2], [3, 4]])).toEqual([0]);
  expect(activeMultiples([])).toEqual([]);
  expect(capOf('Mega cap ($5.14T)')).toBe('5.14T');
  expect(capOf(undefined)).toBe('');
});

test('CSV: every account in one file with an Account column', () => {
  const t = dividendTable(A, [p('KO', { distRate: 4, paymentFrequency: 'Quarterly', lastPrice: 50, currentValue: 3, costBasisTotal: 2 })]);
  // one position needs 1x already, so 1x is the only multiple
  expect(dividendsCsv([t])).toBe('Account,Symbol,Yield %,Value $,0.001 Costs $,Baseline $,Shares,1x Diff $,1x Diff Shares,Market cap\nJoint,KO,4.00,3.00,0.05,2.00,0.060,2.00,0.040,\n');
});
