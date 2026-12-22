/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Holding } from './div-analytics';
import { dividendQuality, factsOf, type QualityFacts } from './dividend-quality';
import type { CriteriaState } from './criteria-feed';
import type { DpsState } from './dps-feed';

const h = (symbol: string, income: number, kind: 'fund' | 'stock' = 'stock'): Holding => ({ symbol, description: `Demo ${symbol}`, kind, value: 100, income, yield: 1, onCost: 1 });
const none: QualityFacts = { dgr: null, payout: null, streak: null };

test('each number is weighted by the income of the stocks that have it and says the part of all income it covers', () => {
  const facts: Record<string, QualityFacts> = { AAAA: { dgr: 10, payout: 40, streak: 20 }, BBBB: { dgr: null, payout: 80, streak: 0 }, FFFF: { dgr: 99, payout: 99, streak: 99 } };
  const q = dividendQuality([h('FFFF', 50, 'fund'), h('AAAA', 30), h('BBBB', 10), h('CCCC', 10)], (s) => facts[s] ?? none);
  expect(q.metrics.dgr).toEqual({ value: 10, coverage: 30, count: 1 });
  expect(q.metrics.payout).toEqual({ value: 50, coverage: 40, count: 2 });
  expect(q.metrics.streak).toEqual({ value: 15, coverage: 40, count: 2 });
  expect(q.fundShare).toBe(50);
  expect(q.holdings).toBe(4);
  expect(q.rows.map((r) => r.symbol)).toEqual(['AAAA', 'BBBB', 'CCCC']);
});

test('funds only, or nothing paying: no number, no coverage', () => {
  const q = dividendQuality([h('FFFF', 5, 'fund')], () => ({ dgr: 1, payout: 1, streak: 1 }));
  expect(q.metrics.dgr).toEqual({ value: null, coverage: 0, count: 0 });
  expect(q.fundShare).toBe(100);
  expect(dividendQuality([], () => none).metrics.payout).toEqual({ value: null, coverage: 0, count: 0 });
});

test('factsOf reads the yearly dividends and the criteria entry, null for what is missing', () => {
  const years: Array<[number, number]> = [2019, 2020, 2021, 2022, 2023, 2024, 2025].map((y, i) => [y, 1.1 ** i]);
  const dps = { loadedAt: 0, asked: [], entries: { AAAA: { asOf: '2026-12-01', years } } } as DpsState;
  const criteria = { stocks: { entries: { AAAA: { payoutRatio: 40, dividendStreak: '7' } } } } as unknown as CriteriaState;
  const f = factsOf('AAAA', dps, criteria);
  expect(f.dgr).toBeCloseTo(10, 6);
  expect(f.payout).toBe(40);
  expect(f.streak).toBeNull();
  expect(factsOf('BBBB', dps, criteria)).toEqual(none);
  expect(factsOf('AAAA', null, null)).toEqual(none);
});
