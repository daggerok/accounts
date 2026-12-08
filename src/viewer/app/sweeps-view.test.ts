/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { parseCandlesFeed, sweepText } from '../../shared/price-candles';
import { sweepLists } from './sweeps-view';

// two entries of the candles-feed vector (made-up symbols and closes): on 2026-07-01 CCCC swept the all-time high, the
// quarter's and the week's high and the week's low; AAAA's feed ends 2026-01-02, so on that day it is stale
const FEED = parseCandlesFeed({ schemaVersion: 1, basis: 'Close', timeframes: ['D', 'W', 'M', 'Q', 'Y'], candles: {
  AAAA: {"asOf":"2026-01-02","close":99,"since":"2023-06-15","D":[["2025-12-30",98,98,98],["2025-12-31",97.25,97.25,97.25],["2026-01-02",99,99,99]],"W":[["2025-12-15",91,91,91],["2025-12-22",92,95,95],["2025-12-29",96.5,99,99]],"M":[["2025-11-01",97,100,97],["2025-12-01",91,101,97.25],["2026-01-01",99,99,99]],"Q":[["2025-07-01",88,90,88],["2025-10-01",85,101,97.25],["2026-01-01",99,99,99]],"Y":[["2024-01-01",60,80.1234,60],["2025-01-01",70,101,97.25],["2026-01-01",99,99,99]],"ath":[[100,"2025-11-03"],[101,"2025-12-12"]]},
  CCCC: {"asOf":"2026-06-30","close":39,"since":"2025-01-06","D":[["2026-06-26",33.5,33.5,33.5],["2026-06-29",42.5,42.5,42.5],["2026-06-30",39,39,39]],"W":[["2026-06-15",33,34,33],["2026-06-22",32,36,33.5],["2026-06-29",39,42.5,39]],"M":[["2026-04-01",30,30,30],["2026-05-01",31,35,33],["2026-06-01",32,42.5,39]],"Q":[null,["2026-01-01",40,40,40],["2026-04-01",30,42.5,39]],"Y":[null,["2025-01-01",20,40,40],["2026-01-01",30,42.5,39]],"ath":[[40,"2025-08-14"],[40,"2025-08-14"]]},
} }, 'stocks');

const pos = (symbol: string, account: string, quantity: number, extra: Partial<Position> = {}): Position => ({
  account, kind: 'position', symbol, description: `${symbol} Fund`, quantity, lastPrice: 39, currentValue: quantity * 39, totalGl: quantity, costBasisTotal: quantity * 38, candles: FEED[symbol], fields: {}, ...extra,
});

test('a sweep of a high goes to Take profit, of a low to Buy the dip; one line a symbol over the accounts', () => {
  const ps: Position[] = [
    pos('CCCC', 'Z0000001', 2), pos('CCCC', 'Z0000002', 3), pos('AAAA', 'Z0000001', 1),
    pos('NONE', 'Z0000001', 1, { candles: undefined }), { account: 'Z0000001', kind: 'core', symbol: 'CORE', description: 'Cash', fields: {} },
  ];
  const { sell, buy, covered } = sweepLists(ps, '2026-07-01');
  expect(covered).toBe(2); // AAAA has candles, stale: counted, nothing swept
  expect(sell.map((l) => [l.symbol, sweepText(l.list)])).toEqual([['CCCC', 'ATH PQH PWH']]);
  expect(buy.map((l) => [l.symbol, sweepText(l.list)])).toEqual([['CCCC', 'PWL']]);
  const s = sell[0]!;
  expect([s.shares, s.value, s.totalGl]).toEqual([5, 195, 5]);
  expect(s.totalGlPct).toBeCloseTo((5 / 190) * 100, 6);
  // the strongest chip is the ATH: the old high 40, the month's highest close 42.5, closed at 39; 39 is 2.5% under 40
  expect([s.top.chip, s.top.level, s.top.extreme, s.top.close]).toEqual(['ATH', 40, 42.5, 39]);
  expect(s.fromLevel).toBeCloseTo(-2.5, 6);
  // the swept week low: the week of 06-22 closed down to 32 under the 33 of the week of 06-15, then closed back above it
  expect([buy[0]!.top.level, buy[0]!.top.extreme, buy[0]!.fromLevel]).toEqual([33, 32, (39 / 33 - 1) * 100]);
  expect(buy[0]!.rank).toBeLessThan(s.rank);
});

test('the strongest first, equal strength A to Z; nothing with candles: covered 0', () => {
  const ps = [pos('CCCC', 'Z0000001', 1), { ...pos('CCCC', 'Z0000001', 1), symbol: 'BBBB' }];
  expect(sweepLists(ps, '2026-07-01').sell.map((l) => l.symbol)).toEqual(['BBBB', 'CCCC']);
  expect(sweepLists([pos('NONE', 'Z0000001', 1, { candles: undefined })], '2026-07-01')).toEqual({ sell: [], buy: [], covered: 0 });
});
