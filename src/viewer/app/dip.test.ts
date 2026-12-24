/// <reference types="bun" />
import { expect, test } from 'bun:test';
import type { SymbolCloses } from '../../shared/closes';
import type { Position } from '../../shared/model';
import { DIP_BARS_MAX, closesEnd, dipBars, dipRows, priceDay, smaOf, vsSma, withAllocation } from './dip';

// made-up closes and positions (account Demo, tail 1111)
const series = (closes: number[]): SymbolCloses => ({ from: '2026-01-01', asOf: '2026-01-10', days: closes.map((_, i) => i), closes });
const pos = (symbol: string, extra: Partial<Position>): Position => ({ account: 'X00001111', kind: 'position', symbol, description: `Demo ${symbol}`, fields: {}, ...extra }) as Position;

test('smaOf averages the last window of closes and gives nothing for a short series', () => {
  expect(smaOf(series([1, 2, 3, 4, 5]), 2)).toBe(4.5);
  expect(smaOf(series([1, 2, 3, 4, 5]), 5)).toBe(3);
  expect(smaOf(series([1, 2, 3, 4, 5]), 6)).toBeNull();
  expect(smaOf(undefined, 2)).toBeNull();
  expect(smaOf(series([1, 2]), 0)).toBeNull();
});

test('vsSma is the price over the average in percent, null without both', () => {
  expect(vsSma(90, 100)).toBe(-10);
  expect(vsSma(110, 100)).toBe(10);
  expect(vsSma(undefined, 100)).toBeNull();
  expect(vsSma(90, null)).toBeNull();
  expect(vsSma(90, 0)).toBeNull();
  expect(vsSma(0, 100)).toBeNull();
});

const ps = [
  pos('AAAA', { lastPrice: 90, currentValue: 900 }),
  pos('BBBB', { lastPrice: 120, currentValue: 1200 }),
  pos('CCCC', { lastPrice: 50, currentValue: 0 }),
  pos('NOHI', { lastPrice: 10, currentValue: 100 }),
];
const onDay = () => '2026-01-10';
const flat = (n: number) => series(Array.from({ length: 10 }, () => n));
const seriesOf = (s: string) => ({ AAAA: flat(100), BBBB: flat(100), CCCC: flat(100) } as Record<string, SymbolCloses>)[s];

test('dipRows: averages and the gap per window, none for a short series or no closes', () => {
  const rows = dipRows(ps, seriesOf, onDay);
  expect(rows.map((r) => r.symbol)).toEqual(['AAAA', 'BBBB', 'CCCC', 'NOHI']);
  expect(rows[0]!.sma[10]).toBe(100);
  expect(rows[0]!.vs[10]).toBe(-10);
  expect(rows[0]!.vs[50]).toBeNull(); // only 10 closes stored
  expect(rows[1]!.vs[10]).toBe(20);
  expect(rows[3]!.vs[10]).toBeNull(); // no closes
});

test('dipRows sums a symbol over accounts and takes the first price', () => {
  const rows = dipRows([pos('AAAA', { lastPrice: 90, currentValue: 900 }), { ...pos('AAAA', { currentValue: 100 }), account: 'X00002222' }], seriesOf, onDay);
  expect(rows).toHaveLength(1);
  expect(rows[0]!.value).toBe(1000);
  expect(rows[0]!.price).toBe(90);
});

test('withAllocation hides the lines with no value only when asked', () => {
  const rows = dipRows(ps, seriesOf, onDay);
  expect(withAllocation(rows, true).map((r) => r.symbol)).toEqual(['AAAA', 'BBBB', 'NOHI']);
  expect(withAllocation(rows, false)).toHaveLength(4);
});

test('dipBars: lowest against the average first, only those with the window, capped', () => {
  const rows = dipRows(ps, seriesOf, onDay);
  expect(dipBars(rows, 10).map((r) => [r.symbol, r.pct])).toEqual([['CCCC', -50], ['AAAA', -10], ['BBBB', 20]]);
  expect(dipBars(rows, 100)).toEqual([]);
  const many = Array.from({ length: DIP_BARS_MAX + 5 }, (_, i) => pos(`S${String(i).padStart(2, '0')}`, { lastPrice: 100 - i, currentValue: 1 }));
  expect(dipBars(dipRows(many, () => flat(100), onDay), 10)).toHaveLength(DIP_BARS_MAX);
});

test('closes that end over a week before the price give no average and name their last day', () => {
  const old = series(Array.from({ length: 12 }, () => 50)); // January 1 to 12
  expect(closesEnd(old)).toBe('2026-01-12');
  const at = (day: string) => dipRows([pos('OLDD', { lastPrice: 100, currentValue: 100 })], () => old, () => day)[0]!;
  expect([at('2026-12-07').vs[10], at('2026-12-07').sma[10], at('2026-12-07').staleEnd]).toEqual([null, null, '2026-01-12']);
  expect(dipBars([at('2026-12-07')], 10)).toEqual([]);
  // a week is a long weekend with holidays at most; a price with no known day is not judged
  expect([at('2026-01-19').vs[10], at('2026-01-19').staleEnd]).toEqual([100, '']);
  expect(at('2026-01-20').staleEnd).toBe('2026-01-12');
  expect(at('').vs[10]).toBe(100);
});

test('priceDay: the New York day of the own read of a position, else of the data', () => {
  expect(priceDay({ asOf: '2026-12-08T01:30:00Z' }, '2026-12-09T15:00:00Z')).toBe('2026-12-07');
  expect(priceDay({}, '2026-12-09T15:00:00Z')).toBe('2026-12-09');
  expect(priceDay({}, 't')).toBe('');
});
