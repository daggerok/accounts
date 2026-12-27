/// <reference types="bun" />
/// <reference lib="esnext" />
// The tickers sold out on the last trading day: every name and number is made up
import { expect, test } from 'bun:test';
import { packCloses, type ClosesStore } from './closes';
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
  const sold = soldOut(rows, WIN, [pos('X00001111', 'CCCC', 5)], STORE, null);
  expect(sold.map((p) => p.symbol)).toEqual(['AAAA', 'BBBB']);
  expect(sold[0]).toMatchObject({ quantity: 3, description: 'ALPHA DEMO', costBasisTotal: 30, costBasisPerShare: 10, fields: { cost_basis_per_share: 10 } });
  expect(sold[0]!.currentValue).toBeUndefined();
  // the lots read so far cover 1 of the 4 shares: no cost is made up
  expect(sold[1]!.costBasisTotal).toBeUndefined();
  expect(soldOut(rows, WIN, [], null, null)[0]).toMatchObject({ symbol: 'AAAA', quantity: 3, description: '' });
});

test('bought more than sold that day is not sold out', () => {
  expect(soldOut([txn('X00001111', 'AAAA', 'SLD', -1), txn('X00001111', 'AAAA', 'BOT', 2)], WIN, [], null, null)).toEqual([]);
});

test('merged: one row per ticker, none for a ticker another shown account holds', () => {
  const rows = [txn('X00001111', 'AAAA', 'SLD', -3), txn('X00002222', 'AAAA', 'SLD', -1), txn('X00001111', 'BBBB', 'SLD', -1)];
  const positions = [pos('X00002222', 'BBBB', 2)];
  const sold = soldOut(rows, WIN, positions, STORE, null);
  const merged = mergeSold(sold, positions, new Set(['X00001111', 'X00002222']));
  expect(merged.map((p) => [p.symbol, p.quantity, p.costBasisTotal, p.accounts])).toEqual([['AAAA', 4, undefined, ['X00001111', 'X00002222']]]);
  expect(mergeSold(sold, positions, new Set(['X00001111'])).map((p) => p.symbol)).toEqual(['AAAA', 'BBBB']);
});

const closes = (bars: Array<[string, number]>): ClosesStore => ({ version: 1, at: '', asked: {}, symbols: { AAAA: packCloses(bars.map(([date, close]) => ({ date, close })))! } });

test('the price is the close before the day of the sale: value, and the gain when the cost is known', () => {
  const rows = [txn('X00001111', 'AAAA', 'SLD', -3)];
  // the sale day's own close is not used
  const [row] = soldOut(rows, WIN, [], STORE, closes([['2026-12-17', 12], ['2026-12-18', 99]]));
  expect(row).toMatchObject({ lastPrice: 12, currentValue: 36, totalGl: 6, totalGlPct: 20 });
  expect(row!.todayGl).toBeUndefined();
  expect(row!.percentOfAccount).toBeUndefined();
  // no cost: the value still, no gain
  const [noCost] = soldOut(rows, WIN, [], null, closes([['2026-12-17', 12]]));
  expect(noCost).toMatchObject({ lastPrice: 12, currentValue: 36 });
  expect(noCost!.totalGl).toBeUndefined();
  // only the sale day's close, or one too old: nothing
  [closes([['2026-12-18', 99]]), closes([['2026-12-01', 12]])].forEach((store) => {
    const [bare] = soldOut(rows, WIN, [], STORE, store);
    expect([bare!.lastPrice, bare!.currentValue, bare!.totalGl, bare!.totalGlPct]).toEqual([undefined, undefined, undefined, undefined]);
    expect(bare!.costBasisTotal).toBe(30);
  });
});

test('merged: value and gain are added up only when every account has them', () => {
  const two: RealizedStore = structuredClone(STORE);
  two.years['2026']!.X00002222 = structuredClone(two.years['2026']!.X00001111!);
  two.years['2026']!.X00002222!.positions[0]!.lots = [lot(1, 6)];
  const rows = [txn('X00001111', 'AAAA', 'SLD', -3), txn('X00002222', 'AAAA', 'SLD', -1)];
  const shown = new Set(['X00001111', 'X00002222']);
  const prices = closes([['2026-12-17', 12]]);
  const [row] = mergeSold(soldOut(rows, WIN, [], two, prices), [], shown);
  expect(row).toMatchObject({ quantity: 4, lastPrice: 12, currentValue: 48, costBasisTotal: 36, totalGl: 12 });
  expect(row!.totalGlPct).toBeCloseTo(100 / 3, 6);
  // one account without a cost: the value stays, no gain
  const [part] = mergeSold(soldOut(rows, WIN, [], STORE, prices), [], shown);
  expect(part!.currentValue).toBe(48);
  expect([part!.costBasisTotal, part!.totalGl, part!.totalGlPct]).toEqual([undefined, undefined, undefined]);
});
