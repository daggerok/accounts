/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Dataset, Position } from '../../shared/model';
import { categories } from './categories';
import type { CriteriaState } from './criteria-feed';
import { lacksSector, stocksSector, withSectors } from './sector-names';
import { sectorAllocation } from './summary';

const pos = (symbol: string, more: Partial<Position>): Position => ({ account: 'X00001111', kind: 'position', symbol, description: symbol, securityType: 'Equity', currentValue: 100, fields: {}, ...more });
const ds = (positions: Position[]): Dataset => ({ version: 1, builtAt: '', asOf: null, accounts: [], positions, warnings: [] });
const source = (entries: Record<string, { sector?: string }>) => ({ criteriaVersion: 1, generatedAt: '', asOf: { feed: '', price: null }, defs: [], stops: [], entries });
const state = { loadedAt: 1, asked: [], failed: [], etfs: null, stocks: source({ AAAA: { sector: 'Energy' }, BBBB: { sector: 'Technology' }, CCCC: { sector: 'Industrials' }, FNDA: { sector: 'Energy' } }) } as unknown as CriteriaState;

test('the eleven sectors of the Stocks app in the names of Fidelity', () => {
  const stocks = ['Basic Materials', 'Communication Services', 'Consumer Cyclical', 'Consumer Defensive', 'Energy', 'Financial Services', 'Healthcare', 'Industrials', 'Real Estate', 'Technology', 'Utilities'];
  expect(stocks.map(stocksSector)).toEqual(['Materials', 'Communication services', 'Consumer discretionary', 'Consumer staples', 'Energy', 'Financials', 'Health care', 'Industrials', 'Real estate', 'Information technology', 'Utilities']);
});

test('only a security that would be Other gets the sector of the Stocks app, and joins the slice Fidelity names', () => {
  const list = [pos('AAAA', { sector: 'Utilities' }), pos('BBBB', {}), pos('BBBB', { sector: 'Information technology' }), pos('DDDD', {}), pos('FNDA', { securityType: 'Exchange Traded' }), pos('FDRXX', { kind: 'core' })];
  expect(list.map(lacksSector)).toEqual([false, true, false, true, false, false]);
  const next = withSectors(ds(list), state);
  expect(next.positions.map((p) => p.sector)).toEqual(['Utilities', 'Information technology', 'Information technology', undefined, undefined, undefined]);
  expect(sectorAllocation(next.positions).find((s) => s.name === 'Information technology')?.value).toBe(200);
  expect(categories(next.positions, 'sector').find((r) => r.name === 'Other')?.value).toBe(100); // DDDD: neither knows it
});

test('nothing to fill gives the same dataset back', () => {
  const full = ds([pos('AAAA', { sector: 'Energy' })]);
  expect(withSectors(full, state)).toBe(full);
  const lacking = ds([pos('BBBB', {})]);
  expect(withSectors(lacking, null)).toBe(lacking);
});
