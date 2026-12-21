/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { strength, tileFill, tiles } from './growth-map';

const pos = (symbol: string, extra: Partial<Position>): Position => ({ account: 'X00001111', kind: 'position', symbol, description: `Demo ${symbol}`, fields: {}, ...extra } as Position);
const ps: Position[] = [
  pos('AAAA', { currentValue: 1200, costBasisTotal: 1000, todayGl: 12, sector: 'Technology', securityType: 'Equity' }),
  pos('AAAA', { account: 'X00002222', currentValue: 800, costBasisTotal: 1000, todayGl: -8, sector: 'Technology', securityType: 'Equity' }),
  pos('BBBB', { currentValue: 500, costBasisTotal: 400, securityType: 'Exchange Traded' }),
  pos('CCCC', { currentValue: 100 }),
  { ...pos('SPAXX', { currentValue: 700 }), kind: 'core' } as Position,
  { ...pos('PEND', { currentValue: 50 }), kind: 'pending' } as Position,
];

test('holdings: the same symbol of two accounts is one tile; cash and pending are left out; largest first', () => {
  const t = tiles(ps, 'holdings', 'total');
  expect(t.map((x) => x.key)).toEqual(['AAAA', 'BBBB', 'CCCC']);
  expect(t[0]).toMatchObject({ value: 2000, gain: 0, pct: 0 });
  expect(t[1]!.pct).toBeCloseTo(25, 9);
  expect(t[2]).toMatchObject({ gain: null, pct: null }); // no cost basis: grey, never a pure profit
  expect(t.reduce((s, x) => s + x.share, 0)).toBeCloseTo(100, 9);
});

test('today: the change of the day over the value a day before; none where Fidelity gave no change', () => {
  const t = tiles(ps, 'holdings', 'today');
  expect(t[0]!.gain).toBe(4);
  expect(t[0]!.pct).toBeCloseTo((4 / 1996) * 100, 9);
  expect(t[1]!.pct).toBeNull();
});

test('sectors and classes group the positions; a security without one is Other', () => {
  expect(tiles(ps, 'sectors', 'total').map((x) => [x.key, x.value])).toEqual([['Technology', 2000], ['Other', 600]]);
  expect(tiles(ps, 'classes', 'total').map((x) => x.key)).toEqual(['Equity', 'ETF', 'Other']);
});

test('the colour strength saturates at 15% and green and red are the theme colours', () => {
  expect(strength(7.5)).toBe(0.5);
  expect(strength(-40)).toBe(1);
  expect(strength(null)).toBe(0);
  expect(tileFill(10)).toContain('var(--gain)');
  expect(tileFill(-10)).toContain('var(--loss)');
  expect(tileFill(null)).toContain('var(--muted)');
  expect(tileFill(15)).not.toBe(tileFill(3));
});
