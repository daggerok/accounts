/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { cardOrder, holdingsOfKind } from './div-layout';
import type { Holding } from './div-analytics';

const h = (symbol: string, kind: 'fund' | 'stock'): Holding => ({ symbol, description: `Demo ${symbol}`, kind, value: 100, income: 5, yield: 5, onCost: 5 });
const hs = [h('AAAA', 'fund'), h('BBBB', 'stock'), h('CCCC', 'fund')];

test('cardOrder: growth sits below the received row only with data, the two donut cards are always last', () => {
  expect(cardOrder(true)).toEqual(['divan-yield', 'divan-dividends', 'divan-quality', 'divan-future', 'divan-received', 'divan-growth', 'divan-holdings', 'divan-diversification']);
  expect(cardOrder(false)).toEqual(['divan-yield', 'divan-dividends', 'divan-quality', 'divan-future', 'divan-received', 'divan-holdings', 'divan-diversification']);
});

test('holdingsOfKind: one pill keeps its side, both on or both off keep every holding', () => {
  expect(holdingsOfKind(hs, 'fund').map((x) => x.symbol)).toEqual(['AAAA', 'CCCC']);
  expect(holdingsOfKind(hs, 'stock').map((x) => x.symbol)).toEqual(['BBBB']);
  expect(holdingsOfKind(hs, 'all').length).toBe(3);
  expect(holdingsOfKind(hs, 'none').length).toBe(3);
});
