/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Account, Position } from '../../shared/model';
import { investmentTable, investmentsCsv } from './investments-report';

// made-up account and positions
const A: Account = { number: 'X1', name: 'Joint', group: 'Investment', balance: 0, todayGl: 0, todayGlPct: 0, asOf: '' };
const p = (symbol: string, o: Partial<Position>): Position => ({ account: 'X1', kind: 'position', symbol, description: symbol, fields: {}, ...o }) as Position;

test('per position: the money to bring the cost basis to $2, $3 ...; steps kept while a $1 order is due, up to the first nobody reached', () => {
  const ps = [
    p('AAA', { costBasisTotal: 1.5, currentValue: 1.6, lastPrice: 10, marketCap: 5, marketCapText: 'Small cap ($5.00B)' }),
    p('BBB', { costBasisTotal: 2.5, currentValue: 2.4, lastPrice: 20, marketCap: 9 }),
    p('BIG', { costBasisTotal: 500, currentValue: 500, lastPrice: 50 }), // past every step
    p('SPAXX', { costBasisTotal: 0, currentValue: 0 }),
  ];
  const t = investmentTable(A, ps);
  // $2: AAA needs 0.50 (no $1 order), BBB nothing; $3: AAA 1.50 (a $1 order), BBB 0.50, nobody at 0 -> stop
  expect(t.steps).toEqual([3]);
  // ordered by the last shown step, the smallest first
  expect(t.lines.map((l) => l.symbol)).toEqual(['BBB', 'AAA']);
  const aaa = t.lines[1]!;
  expect([aaa.diffs[0], aaa.diffShares[0], aaa.shares, aaa.marketCapText]).toEqual([1.5, 0.15, 0.16, '5.00B']);
});

test('equal needs: the larger market cap first; CSV with an Account column', () => {
  const t = investmentTable(A, [p('S', { costBasisTotal: 0, lastPrice: 4, marketCap: 1 }), p('L', { costBasisTotal: 0, lastPrice: 4, marketCap: 2 })]);
  expect(t.lines.map((l) => l.symbol)).toEqual(['L', 'S']);
  expect(t.steps).toEqual([2]);
  expect(investmentsCsv([t]).split('\n')[0]).toBe('Account,Symbol,Current $,Costs $,Shares,Market cap,$2 Diff,$2 Shares Diff');
  expect(investmentsCsv([t]).split('\n')[1]).toBe('Joint,L,0.00,0.00,0.000,,2.00,0.500');
});

test('no cost basis is not a cost of $0: no step, no advice to buy, the last line, empty in the CSV', () => {
  const t = investmentTable(A, [p('NOCB', { currentValue: 900, lastPrice: 9, marketCap: 99 }), p('AAA', { costBasisTotal: 1, currentValue: 1, lastPrice: 10 })]);
  expect(t.steps).toEqual([2]);
  expect(t.lines.map((l) => [l.symbol, l.cost, l.diffs[0], l.diffShares[0]])).toEqual([['AAA', 1, 1, 0.1], ['NOCB', null, null, null]]);
  expect(investmentsCsv([t]).split('\n')[2]).toBe('Joint,NOCB,900.00,,100.000,,,');
  // alone it opens no steps
  expect(investmentTable(A, [p('NOCB', { currentValue: 900, lastPrice: 9 })]).steps).toEqual([]);
});
