/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { fundamentalsFrame, fundamentalsLater, fundamentalsUrl, reopens } from './fundamentals';

test('a stock opens its ticker page in the Stocks tab of the investments site; an ETF or a fund gets none', () => {
  expect(fundamentalsUrl({ symbol: 'AAPL', securityType: 'Equity' })).toBe('https://daggerok.github.io/investments/#stocks/ticker=AAPL');
  expect(fundamentalsUrl({ symbol: 'BRK/B', securityType: 'Equity' })).toBe('https://daggerok.github.io/investments/#stocks/ticker=BRK-B');
  expect(fundamentalsUrl({ symbol: 'O', securityType: 'Other', securitySubType: 'REIT' })).toBe('https://daggerok.github.io/investments/#stocks/ticker=O');
  expect(fundamentalsUrl({ symbol: 'VOO', securityType: 'Exchange Traded' })).toBeNull();
  expect(fundamentalsUrl({ symbol: 'FXAIX', securityType: 'Mutual Fund' })).toBeNull();
  expect(fundamentalsUrl({ symbol: '', securityType: 'Equity' })).toBeNull();
});

test('the window shows the Stocks app alone; an ETF or a fund waits for its page', () => {
  expect(fundamentalsFrame({ symbol: 'BRK/B', securityType: 'Equity' })).toBe('https://daggerok.github.io/Stocks/?embed=1&chart=1&theme=light&lang=en#ticker=BRK-B');
  // Fidelity's BRKB is BRK-B in Stocks (owner 2026-12-08)
  expect(fundamentalsFrame({ symbol: 'BRKB', securityType: 'Equity' })).toBe('https://daggerok.github.io/Stocks/?embed=1&chart=1&theme=light&lang=en#ticker=BRK-B');
  expect(fundamentalsFrame({ symbol: 'KO', securityType: 'Equity' }, true, 'ru')).toBe('https://daggerok.github.io/Stocks/?embed=1&chart=1&theme=dark&lang=ru#ticker=KO');
  expect(fundamentalsFrame({ symbol: 'VOO', securityType: 'Exchange Traded' })).toBeNull();
  expect(fundamentalsLater({ symbol: 'VOO', securityType: 'Exchange Traded', kind: 'position' })).toBe(true);
  expect(fundamentalsLater({ symbol: 'AAPL', securityType: 'Equity', kind: 'position' })).toBe(false);
  expect(fundamentalsLater({ symbol: 'SPAXX', securityType: 'Money Market', kind: 'core' })).toBe(false);
});

test('after a reload only the first link of the symbol whose window was open opens it again', () => {
  expect(reopens('AAPL', 'AAPL', false)).toBe(true);
  expect(reopens('AAPL', 'AAPL', true)).toBe(false);
  expect(reopens('AAPL', 'MSFT', false)).toBe(false);
  expect(reopens('', 'AAPL', false)).toBe(false);
});
