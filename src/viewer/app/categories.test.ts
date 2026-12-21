/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { categories, categoriesCsv, categoriesFile } from './categories';

const pos = (symbol: string, extra: Partial<Position>): Position => ({ account: 'X00001111', kind: 'position', symbol, description: `Demo ${symbol}`, fields: {}, ...extra });
const ps: Position[] = [
  pos('AAAA', { sector: 'Technology', securityType: 'Equity', currentValue: 600, costBasisTotal: 400 }),
  pos('BBBB', { sector: 'Technology', securityType: 'Equity', currentValue: 200, costBasisTotal: 300 }),
  pos('CCCC', { sector: 'Utilities', securityType: 'Equity', currentValue: 100, costBasisTotal: 100 }),
  pos('FFFF', { securityType: 'Exchange Traded', currentValue: 70 }),
  { account: 'X00001111', kind: 'core', symbol: 'CORE', description: 'Demo cash', fields: {}, currentValue: 50 },
  { account: 'X00001111', kind: 'pending', symbol: 'Pending', description: 'Demo pending', fields: {}, currentValue: 999 },
];

test('by sector: value, invested, gain and share, largest first, funds and cash apart', () => {
  const rows = categories(ps, 'sector');
  expect(rows.map((r) => r.name)).toEqual(['Technology', 'Utilities', 'Other', 'Cash']);
  const tech = rows[0]!;
  expect([tech.value, tech.invested, tech.gain]).toEqual([800, 700, 100]);
  expect(tech.pct).toBeCloseTo(78.431, 2);
  expect(tech.gainPct).toBeCloseTo(14.2857, 3);
  expect(rows.reduce((s, r) => s + r.pct, 0)).toBeCloseTo(100);
});

test('cash gains nothing; a category with no cost basis has no gain at all', () => {
  const rows = categories(ps, 'sector');
  const cash = rows.find((r) => r.name === 'Cash')!;
  expect([cash.invested, cash.gain, cash.gainPct]).toEqual([50, 0, 0]);
  const other = rows.find((r) => r.name === 'Other')!;
  expect([other.value, other.invested, other.gain, other.gainPct]).toEqual([70, 0, null, null]);
});

test('by security type: Exchange Traded is named ETF; no positions, no rows', () => {
  expect(categories(ps, 'type').map((r) => r.name)).toEqual(['Equity', 'ETF', 'Cash']);
  expect(categories([], 'sector')).toEqual([]);
});

test('the export: header, one line a category, names with a comma quoted', () => {
  const csv = categoriesCsv([{ name: 'Demo, Inc', value: 10.005, invested: 8, gain: 2, gainPct: 25, pct: 100 }, { name: 'X', value: 1, invested: 0, gain: null, gainPct: null, pct: 0 }]);
  expect(csv).toBe('Name,Value,Invested,Gain,Gain %,Allocation %\n"Demo, Inc",10.01,8,2,25,100\nX,1,0,,,0\n');
  expect(categoriesFile('sector', '2026-12-20')).toBe('accounts-categories-sector-2026-12-20.csv');
});
