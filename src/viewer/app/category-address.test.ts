/// <reference types="bun" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { categorySlug, findCategory } from './category-address';

const pos = (symbol: string, extra: Partial<Position>): Position => ({ account: 'X00001111', kind: 'position', symbol, description: `Demo ${symbol}`, fields: {}, currentValue: 100, ...extra });
const ps = [pos('AAAA', { sector: 'Information technology', securityType: 'Equity' }), pos('FFFF', { securityType: 'Exchange Traded' }), pos('ZZZZ', { securityType: 'Equity' }), pos('NNNN', {})];

test('slugs: lower case words joined by a dash; the Other of the type cut has a word of its own', () => {
  expect([categorySlug('sector', 'Information technology'), categorySlug('sector', 'Other'), categorySlug('type', 'Other'), categorySlug('type', 'ETF')]).toEqual(['information-technology', 'other', 'type-other', 'etf']);
});

test('a word finds its category in either cut, the chosen one first; an unknown word finds nothing', () => {
  expect(findCategory(ps, 'information-technology', 'type')).toEqual({ cut: 'sector', name: 'Information technology' });
  expect(findCategory(ps, 'etf', 'sector')).toEqual({ cut: 'type', name: 'ETF' });
  expect(findCategory(ps, 'other', 'type')).toEqual({ cut: 'sector', name: 'Other' });
  expect(findCategory(ps, 'type-other', 'sector')).toEqual({ cut: 'type', name: 'Other' });
  expect(findCategory(ps, 'funds', 'sector')).toEqual({ cut: 'sector', name: 'Funds' });
  expect(findCategory(ps, 'nobody', 'sector')).toBeNull();
});

test('with X-ray on a word is looked up in the categories X-ray gives', () => {
  const names = (cut: 'sector' | 'type') => (cut === 'sector' ? ['Bonds'] : []);
  expect(findCategory(ps, 'bonds', 'type', names)).toEqual({ cut: 'sector', name: 'Bonds' });
  expect(findCategory(ps, 'funds', 'sector', names)).toBeNull();
});
