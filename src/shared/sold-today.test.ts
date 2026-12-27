/// <reference types="bun" />
/// <reference lib="esnext" />
// The tickers sold out on the last trading day: every name and number is made up
import { expect, test } from 'bun:test';
import type { Position } from './model';
import type { RealizedStore } from './realized';
import { mergeSold, soldOut } from './sold-today';
import type { Txn } from './transactions';

const WIN = { from: '2026-12-18', to: '2026-12-20' };
const txn = (account: string, symbol: string, mnemonic: string, qty: number, date = '2026-12-18'): Txn => ({ account, symbol, mnemonic, qty, date, cat: '', sub: '', dir: '', net: 0, desc: '', cancelled: false });
const pos = (account: string, symbol: string, quantity: number): Position => ({ account, kind: 'position', symbol, description: `${symbol} DEMO`, securityType: 'Equity', quantity, fields: {} });
const lot = (quantity: number, cost: number) => ({ acquired: '2026-01-05', sold: '2026-12-18', quantity, cost, proceeds: cost, gain: 0, term: 'short' as const });
const STORE: RealizedStore = { version: 1, at: '', years: { 2026: { X00001111: { shortTerm: 0, longTerm: 0, total: 0, washShort: 0, washLong: 0, positions: [
  { symbol: 'AAAA', description: 'ALPHA DEMO', cusip: '000000AA1', cost: 30, proceeds: 30, shortTerm: 0, longTerm: 0, total: 0, lots: [lot(1, 10), lot(2, 20)] },
  { symbol: 'BBBB', description: 'BETA DEMO', cusip: '000000BB2', cost: 5, proceeds: 5, shortTerm: 0, longTerm: 0, total: 0, lots: [lot(1, 5)] },
] } } } };

test('a ticker sold out in the window: its shares and cost basis; still held, only bought or sold earlier: no row', () => {
  const rows = [txn('X00001111', 'AAAA', 'SLD', -3), txn('X00001111', 'BBBB', 'SLD', -4), txn('X00001111', 'CCCC', 'SLD', -1), txn('X00001111', 'DDDD', 'BOT', 1), txn('X00001111', 'EEEE', 'SLD', -1, '2026-12-10')];
  const sold = soldOut(rows, WIN, [pos('X00001111', 'CCCC', 5)], STORE);
  expect(sold.map((p) => p.symbol)).toEqual(['AAAA', 'BBBB']);
  expect(sold[0]).toMatchObject({ quantity: 3, description: 'ALPHA DEMO', costBasisTotal: 30, costBasisPerShare: 10, fields: { cost_basis_per_share: 10 } });
  expect(sold[0]!.currentValue).toBeUndefined();
  // the lots read so far cover 1 of the 4 shares: no cost is made up
  expect(sold[1]!.costBasisTotal).toBeUndefined();
  expect(soldOut(rows, WIN, [], null)[0]).toMatchObject({ symbol: 'AAAA', quantity: 3, description: '' });
});

test('bought more than sold that day is not sold out', () => {
  expect(soldOut([txn('X00001111', 'AAAA', 'SLD', -1), txn('X00001111', 'AAAA', 'BOT', 2)], WIN, [], null)).toEqual([]);
});

test('merged: one row per ticker, none for a ticker another shown account holds', () => {
  const rows = [txn('X00001111', 'AAAA', 'SLD', -3), txn('X00002222', 'AAAA', 'SLD', -1), txn('X00001111', 'BBBB', 'SLD', -1)];
  const positions = [pos('X00002222', 'BBBB', 2)];
  const sold = soldOut(rows, WIN, positions, STORE);
  const merged = mergeSold(sold, positions, new Set(['X00001111', 'X00002222']));
  expect(merged.map((p) => [p.symbol, p.quantity, p.costBasisTotal, p.accounts])).toEqual([['AAAA', 4, undefined, ['X00001111', 'X00002222']]]);
  expect(mergeSold(sold, positions, new Set(['X00001111'])).map((p) => p.symbol)).toEqual(['AAAA', 'BBBB']);
});
