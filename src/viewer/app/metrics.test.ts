/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { betaWord, dailyReturns, indexReturn, MIN_RETURNS, portfolioPe, portfolioReturns, ratioWord, ratios, riskFreePct, scalePos } from './metrics';

// made-up data: account Demo, tail 1111
const pos = (symbol: string, extra: Partial<Position>): Position => ({ account: 'X00001111', kind: 'position', symbol, description: `Demo ${symbol}`, fields: {}, ...extra });
const day = (i: number): string => new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
const series = (values: number[]) => values.map((value, i) => ({ date: day(i), value }));

test('the risk-free rate is the SEC yield of the first SPAXX found, 0 without one', () => {
  expect(riskFreePct([pos('AAAA', { secYield: 9 }), pos('SPAXX**', { kind: 'core', secYield: 4.1 }), pos('SPAXX', { kind: 'core', secYield: 3 })])).toBe(4.1);
  expect(riskFreePct([pos('AAAA', { secYield: 9 })])).toBe(0);
  expect(riskFreePct([pos('SPAXX', { kind: 'core' })])).toBe(0);
});

test('daily returns: neighbouring points, a gap over five days is no return, only the last year counts', () => {
  expect(dailyReturns(series([100, 110, 99])).map((r) => Math.round(r * 1e4) / 1e4)).toEqual([0.1, -0.1]);
  const gap = [{ date: '2026-01-01', value: 100 }, { date: '2026-01-10', value: 150 }, { date: '2026-01-11', value: 165 }];
  expect(dailyReturns(gap).map((r) => Math.round(r * 1e4) / 1e4)).toEqual([0.1]);
  const old = [{ date: '2025-01-01', value: 100 }, { date: '2025-01-02', value: 200 }, { date: '2026-01-01', value: 200 }, { date: '2026-01-02', value: 220 }];
  expect(dailyReturns(old).length).toBe(1);
  expect(dailyReturns([])).toEqual([]);
});

test('the returns of the portfolio leave the money put in out', () => {
  const points = series([100, 150, 151.5]); // 50 deposited on day 1: no gain that day
  const flows = [{ date: day(1), net: 50 }];
  const r = portfolioReturns(points, flows);
  expect(r[0]).toBeCloseTo(0, 10);
  expect(r[1]).toBeCloseTo(0.01, 10);
});

test('Sharpe and Sortino by the formulas: 252 days alternating +1% and -0.5%, risk-free 0', () => {
  const r = Array.from({ length: MIN_RETURNS + 52 }, (_, i) => (i % 2 === 0 ? 0.01 : -0.005));
  const n = r.length;
  const m = 0.0025;
  const std = Math.sqrt(r.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1));
  const down = Math.sqrt((n / 2) * 0.005 ** 2 / n);
  const out = ratios(r, 0);
  expect(out.days).toBe(n);
  expect(out.sharpe!).toBeCloseTo((m * 252) / (std * Math.sqrt(252)), 8);
  expect(out.sortino!).toBeCloseTo((m * 252) / (down * Math.sqrt(252)), 8);
  expect(out.sortino!).toBeGreaterThan(out.sharpe!);
});

test('the risk-free rate lowers both ratios; no down day has no Sortino; a flat series has no Sharpe', () => {
  const r = Array.from({ length: 250 }, (_, i) => (i % 2 === 0 ? 0.01 : -0.005));
  expect(ratios(r, 5).sharpe!).toBeLessThan(ratios(r, 0).sharpe!);
  const up = Array.from({ length: 250 }, (_, i) => 0.001 + (i % 2) * 0.001);
  expect(ratios(up, 0).sortino).toBeNull();
  expect(ratios(up, 0).sharpe).not.toBeNull();
  expect(ratios(Array.from({ length: 250 }, () => 0.001), 0).sharpe).toBeNull();
});

test('not enough days is null, never a number', () => {
  expect(ratios(Array.from({ length: MIN_RETURNS - 1 }, () => 0.01), 0)).toEqual({ sharpe: null, sortino: null, days: MIN_RETURNS - 1 });
});

test('the words of a ratio: bands at 0, 1, 2, 3', () => {
  expect([-0.1, 0, 0.99, 1, 1.99, 2, 2.99, 3, 5].map(ratioWord)).toEqual(['poor', 'fair', 'fair', 'good', 'good', 'veryGood', 'veryGood', 'excellent', 'excellent']);
});

test('portfolio P/E: stocks only, weighted by value, a symbol over two accounts is one line, N of M counted', () => {
  const ps = [
    pos('AAAA', { securityType: 'Equity', currentValue: 1000, fields: { pe_ratio: 10 } }),
    pos('AAAA', { securityType: 'Equity', currentValue: 1000, account: 'X00002222', fields: { pe_ratio: 10 } }),
    pos('BBBB', { securityType: 'Equity', currentValue: 2000, fields: { pe_ratio: 40 } }),
    pos('CCCC', { securityType: 'Equity', currentValue: 500, fields: {} }),
    pos('DDDD', { securityType: 'Equity', currentValue: 500, fields: { pe_ratio: -3 } }),
    pos('EEEE', { securityType: 'Exchange Traded', currentValue: 9000, fields: { pe_ratio: 20 } }),
    pos('SPAXX', { kind: 'core', currentValue: 100 }),
  ];
  expect(portfolioPe(ps)).toEqual({ pe: 25, counted: 2, total: 4 });
  expect(portfolioPe([pos('CCCC', { securityType: 'Equity', currentValue: 5, fields: {} })])).toEqual({ pe: null, counted: 0, total: 1 });
  expect(portfolioPe([])).toEqual({ pe: null, counted: 0, total: 0 });
});

test('the place on a scale is kept on the track', () => {
  expect([scalePos(35, 0, 70), scalePos(-5, 0, 70), scalePos(90, 0, 70), scalePos(1, 0, 0)]).toEqual([0.5, 0, 1, 0]);
});

test('an index return needs closes on both days', () => {
  const s = { from: '2026-01-01', asOf: '2026-01-11', days: [0, 10], closes: [100, 110] };
  expect(indexReturn(s, '2026-01-01', '2026-01-11')).toBeCloseTo(10, 8);
  expect(indexReturn(s, '2025-06-01', '2026-01-11')).toBeNull();
  expect(indexReturn(undefined, '2026-01-01', '2026-01-11')).toBeNull();
});

test('the beta word', () => {
  expect([0.5, 0.8, 1, 1.2, 1.5].map(betaWord)).toEqual(['low', 'market', 'market', 'market', 'high']);
});
