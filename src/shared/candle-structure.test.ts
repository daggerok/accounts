/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { isDowntrend, isSteady, isUptrend, threeOf, type Three } from './candle-structure';
import type { Candle, SymbolCandles } from './price-candles';

// candles as [low, high] pairs, start and close made up
const three = (a: [number, number], b: [number, number], c: [number, number]): Three =>
  [a, b, c].map((p, i): Candle => [`2026-0${i + 1}-01`, p[0], p[1], p[1]]) as [Candle, Candle, Candle];

test('uptrend and downtrend', () => {
  const up = three([10, 12], [11, 13], [12, 14]);
  expect(isUptrend(up)).toBe('match');
  expect(isDowntrend(up)).toBe('fail');
  const down = three([12, 14], [11, 13], [10, 12]);
  expect(isDowntrend(down)).toBe('match');
  expect(isUptrend(down)).toBe('fail');
});

test('steady consolidation', () => {
  const side = three([10, 11], [9.9, 11.2], [9.85, 11.1]);
  expect(isSteady(side, 2, 15)).toBe('match');
  expect(isUptrend(side)).toBe('fail');
  expect(isDowntrend(side)).toBe('fail');
  expect(isSteady(three([10, 11], [9.9, 11.2], [9.0, 10.5]), 2, 15)).toBe('fail');
  const wide = three([10, 11], [10, 12], [10, 11.8]);
  expect(isSteady(wide, 2, 15)).toBe('fail');
  expect(isSteady(wide, 2, 20)).toBe('match');
});

test('a null candle is missing for all three', () => {
  expect(isUptrend(null)).toBe('missing');
  expect(isDowntrend(null)).toBe('missing');
  expect(isSteady(null, 2, 15)).toBe('missing');
});

test('threeOf reads the timeframe of an entry', () => {
  const c: Candle = ['2026-01-01', 1, 2, 2];
  const entry = { M: [c, c, c], W: [null, c, c] } as unknown as SymbolCandles;
  expect(threeOf(entry, 'M')).toEqual([c, c, c]);
  expect(threeOf(entry, 'W')).toBeNull();
  expect(threeOf(undefined, 'M')).toBeNull();
});
