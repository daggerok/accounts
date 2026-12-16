/// <reference types="bun" />
/// <reference lib="esnext" />
// The rows a screen is counted on and the rows of the table (plan composable-screener, step 1): both narrow by the Funds and
// Stocks of the Positions head card first (`kind` = pref positionsOf), so a screen never lists a fund while Funds is off.
// Every symbol and number is made up
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import type { FilterGroupNode } from '../../shared/filter-tree';
import { columnTypes } from '../../shared/typed-columns';
import { positionColumn } from './position-columns';
import { buildRegistry, columnRule } from './screen-predicates';
import { countTree, noDataLines, screenRows, type TreeCount } from './screen-universe';

const P = (symbol: string, securityType: string, dividendAmount: number, distRate: number): Position =>
  ({ account: 'T0000001', kind: 'position', symbol, description: `${symbol} DEMO`, quantity: 1, currentValue: 100, securityType, fields: { dividend_amount: dividendAmount }, distRate });
const ROWS = [P('S1', 'Equity', 1, 9), P('S2', 'Equity', 1, 3), P('S3', 'Equity', 0, 9), P('S4', 'Equity', 0, 3), P('F1', 'Exchange Traded', 1, 9), P('F2', 'Mutual Fund', 0, 3)];
const typed = ['dividendAmount', 'distRate'].map((k) => positionColumn(k));
const types = columnTypes(typed, ROWS, {}).types;
const u = { rows: ROWS, typed, types };
const registry = buildRegistry({ typed, types, label: (k) => k });
// it matches S1, S2, S3 and F1
const OR: FilterGroupNode = { id: 'n0', kind: 'group', combinator: 'OR', children: [columnRule('n1', 'dividendAmount', '>0'), columnRule('n2', 'distRate', '>8')] };
const symbols = (ps: Position[]): string[] => ps.map((p) => p.symbol);

test('the counter counts only what the Funds and Stocks of the head card leave', () => {
  const count = (kind: 'all' | 'stock' | 'fund' | 'none') => { const c = countTree(OR, u, (k) => k, kind); return [c.matched, c.total]; };
  expect(count('all')).toEqual([4, 6]);
  expect(count('stock')).toEqual([3, 4]);
  expect(count('fund')).toEqual([1, 2]);
  expect(count('none')).toEqual([4, 6]);
});

test('the rows of the table: no fund while Funds is off, although a fund matches the tree (the owner\'s case)', () => {
  expect(symbols(screenRows(ROWS, 'stock', null, OR, registry))).toEqual(['S1', 'S2', 'S3']);
  expect(symbols(screenRows(ROWS, 'fund', null, OR, registry))).toEqual(['F1']);
  expect(symbols(screenRows(ROWS, 'all', null, OR, registry))).toEqual(['S1', 'S2', 'S3', 'F1']);
  expect(symbols(screenRows(ROWS, 'stock', null, null, registry))).toEqual(['S1', 'S2', 'S3', 'S4']);
  // the header filters narrow too, the order is kept
  expect(symbols(screenRows(ROWS, 'all', (p) => p.symbol !== 'S2', OR, registry))).toEqual(['S1', 'S3', 'F1']);
});

test('the no-data tooltip names the first 20 rows, then how many more', () => {
  const noData = Array.from({ length: 25 }, (_, i) => ({ symbol: `D${i + 1}`, missing: ['Total %', 'Dist. rate'] }));
  const count: TreeCount = { matched: 0, total: 25, noData };
  const lines = noDataLines(count, (n) => `and ${n} more`);
  expect(lines.length).toBe(21);
  expect(lines[0]).toBe('D1: Total %, Dist. rate');
  expect(lines[20]).toBe('and 5 more');
  expect(noDataLines({ ...count, noData: noData.slice(0, 3) }, (n) => `and ${n} more`).length).toBe(3);
});
