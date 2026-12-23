/// <reference types="bun" />
/// <reference lib="esnext" />
// The rules of the Growth analytics charts on made-up balances
import { expect, test } from 'bun:test';
import { packCloses } from '../../shared/closes';
import { benchmarkLine, coveredPeriods, flowsRead, growthIndex, growthStart, indexChange, investedLine, lineRange, periodTwr, pointsIn, pointsFrom, rebase, yearReturns } from './growth';

const pt = (date: string, value: number) => ({ date, value });

test('the start of a period is counted back from the last day; YTD is January 1; all is the first point', () => {
  expect(growthStart('1m', '2026-12-21', '2024-01-01')).toBe('2026-11-21');
  expect(growthStart('1y', '2026-12-21', '2024-01-01')).toBe('2025-12-21');
  expect(growthStart('ytd', '2026-12-21', '2024-01-01')).toBe('2026-01-01');
  expect(growthStart('all', '2026-12-21', '2024-01-01')).toBe('2024-01-01');
});

test('only the periods the history covers in full are offered, all always', () => {
  expect(coveredPeriods([pt('2026-11-10', 1), pt('2026-12-21', 2)])).toEqual(['1m', 'all']);
  expect(coveredPeriods([pt('2024-01-02', 1), pt('2026-12-21', 2)])).toEqual(['1m', '3m', '6m', 'ytd', '1y', 'all']);
  expect(coveredPeriods([])).toEqual([]);
  expect(pointsFrom([pt('2026-01-01', 1), pt('2026-02-01', 2)], '2026-01-15')).toEqual([pt('2026-02-01', 2)]);
});

test('invested is the sum of the flows up to each day, the first balance included', () => {
  const flows = [{ date: '2026-01-01', net: 1000 }, { date: '2026-01-03', net: 500 }, { date: '2026-01-05', net: -200 }];
  const pts = [pt('2026-01-01', 1000), pt('2026-01-02', 1010), pt('2026-01-03', 1520), pt('2026-01-06', 1330)];
  expect(investedLine(pts, flows).map((p) => p.value)).toEqual([1000, 1000, 1500, 1300]);
});

test('a deposit is not growth: the index moves only with the market', () => {
  const pts = [pt('2026-01-01', 1000), pt('2026-01-02', 1100), pt('2026-01-03', 1650)]; // +10%, then 500 in and +0% market (1100 -> 1600 -> 1650 is +3.125%)
  const idx = growthIndex(pts, [{ date: '2026-01-01', net: 1000 }, { date: '2026-01-03', net: 500 }]);
  expect(idx[0]!.value).toBe(100);
  expect(idx[1]!.value).toBeCloseTo(110, 6);
  expect(idx[2]!.value).toBeCloseTo(110 * (1150 / 1100), 6);
  expect(growthIndex([], [])).toEqual([]);
});

test('a zero or lost balance carries the index on instead of dividing by it', () => {
  const idx = growthIndex([pt('2026-01-01', 0), pt('2026-01-02', 50)], [{ date: '2026-01-02', net: 50 }]);
  expect(idx.map((p) => p.value)).toEqual([100, 100]);
});

test('rebase starts a period at 100 and the change is read from it', () => {
  const r = rebase([pt('a', 120), pt('b', 132), pt('c', 108)]);
  expect(r.map((p) => Math.round(p.value * 1e6) / 1e6)).toEqual([100, 110, 90]);
  expect(indexChange(r)).toBeCloseTo(-10, 9);
  expect(indexChange([pt('a', 100)])).toBeNull();
  expect(rebase([])).toEqual([]);
});

test('the return of each calendar year: from the year before\'s last point; the first and the open year are partial', () => {
  const idx = [pt('2024-06-01', 100), pt('2024-12-31', 120), pt('2025-06-01', 110), pt('2025-12-31', 150), pt('2026-03-01', 135)];
  const y = yearReturns(idx);
  expect(y.map((r) => [r.year, Math.round(r.pct * 100) / 100, r.partial])).toEqual([['2024', 20, true], ['2025', 25, false], ['2026', -10, true]]);
  expect(yearReturns([])).toEqual([]);
});

test('the gain percent is the gain over the money put in, and null with no base', async () => {
  const { gainPct } = await import('./growth');
  expect(gainPct(50, 200)).toBe(25);
  expect(gainPct(-10, 200)).toBe(-5);
  expect(gainPct(null, 200)).toBeNull();
  expect(gainPct(50, 0)).toBeNull();
  expect(gainPct(50, undefined)).toBeNull();
});

test('periodTwr: a number only with the transactions read, else what is missing', () => {
  const index = [{ date: '2026-01-01', value: 100 }, { date: '2026-02-01', value: 110 }];
  expect('pct' in periodTwr(index, '2026-01-01', true)).toBe(true);
  expect(periodTwr(index, '2026-01-01', false)).toEqual({ missing: 'transactions' });
  expect(periodTwr(index, '2026-02-01', true)).toEqual({ missing: 'balances' });
  expect(periodTwr([], '', false)).toEqual({ missing: 'balances' });
});

test('flowsRead: only when the transactions of every shown account were read', () => {
  const store = { synced: { X00001111: '2026-02-01' } };
  expect(flowsRead(store, ['X00001111'])).toBe(true);
  expect(flowsRead(store, ['X00001111', 'X00002222'])).toBe(false);
  expect(flowsRead(null, ['X00001111'])).toBe(false);
});

test('a period ends at the last balance; typed dates stay inside the history, a missing one is its end, reversed ones are put right', () => {
  const [first, last] = ['2025-03-03', '2026-12-21'];
  expect(lineRange('1y', first, last, '2026-01-01', '2026-02-01')).toEqual({ from: '2025-12-21', to: last }); // the dates wait for their pill
  expect(lineRange('custom', first, last, '2026-01-05', '2026-02-02')).toEqual({ from: '2026-01-05', to: '2026-02-02' });
  expect(lineRange('custom', first, last)).toEqual({ from: first, to: last });
  expect(lineRange('custom', first, last, '0002-01-01', '2030-01-01')).toEqual({ from: first, to: last });
  expect(lineRange('custom', first, last, '2026-02-02', '2026-01-05')).toEqual({ from: '2026-01-05', to: '2026-02-02' });
  expect(lineRange('1m', '', '')).toEqual({ from: '', to: '' });
  expect(pointsIn([pt('2026-01-04', 1), pt('2026-01-05', 2), pt('2026-02-02', 3), pt('2026-02-03', 4)], { from: '2026-01-05', to: '2026-02-02' }).map((p) => p.value)).toEqual([2, 3]);
});

test('the benchmark is the stored closes from 100; a weekend takes Friday; one day with no close and there is no line at all', () => {
  const closes = packCloses([{ date: '2026-12-10', close: 200 }, { date: '2026-12-11', close: 210 }, { date: '2026-12-14', close: 190 }])!;
  const line = benchmarkLine(closes, [pt('2026-12-10', 100), pt('2026-12-12', 101), pt('2026-12-14', 99)])!;
  expect(line.map((p) => p.date)).toEqual(['2026-12-10', '2026-12-12', '2026-12-14']);
  expect(line.map((p) => Math.round(p.value * 100) / 100)).toEqual([100, 105, 95]);
  expect(benchmarkLine(closes, [pt('2026-12-09', 100), pt('2026-12-10', 101)])).toBeNull(); // starts before the closes
  expect(benchmarkLine(closes, [pt('2026-12-14', 100), pt('2026-12-30', 101)])).toBeNull(); // ends over a week after them
  expect(benchmarkLine(undefined, [pt('2026-12-10', 100), pt('2026-12-11', 101)])).toBeNull();
});
