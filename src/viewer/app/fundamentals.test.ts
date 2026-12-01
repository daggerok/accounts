/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { fundamentalsUrl } from './fundamentals';

test('a stock opens its ticker page in the Stocks tab of the investments site; an ETF or a fund gets none', () => {
  expect(fundamentalsUrl({ symbol: 'AAPL', securityType: 'Equity' })).toBe('https://daggerok.github.io/investments/#stocks/ticker=AAPL');
  expect(fundamentalsUrl({ symbol: 'BRK/B', securityType: 'Equity' })).toBe('https://daggerok.github.io/investments/#stocks/ticker=BRK-B');
  expect(fundamentalsUrl({ symbol: 'O', securityType: 'Other', securitySubType: 'REIT' })).toBe('https://daggerok.github.io/investments/#stocks/ticker=O');
  expect(fundamentalsUrl({ symbol: 'VOO', securityType: 'Exchange Traded' })).toBeNull();
  expect(fundamentalsUrl({ symbol: 'FXAIX', securityType: 'Mutual Fund' })).toBeNull();
  expect(fundamentalsUrl({ symbol: '', securityType: 'Equity' })).toBeNull();
});
