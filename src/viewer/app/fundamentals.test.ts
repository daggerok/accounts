/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { chartable, chartTicker, fundamentalsFrame, fundamentalsUrl } from './fundamentals';

test('a stock opens its ticker page in the Stocks tab of the investments site; an ETF or a fund gets none', () => {
  expect(fundamentalsUrl({ symbol: 'AAPL', securityType: 'Equity' })).toBe('https://daggerok.github.io/investments/#stocks/ticker=AAPL');
  expect(fundamentalsUrl({ symbol: 'BRK/B', securityType: 'Equity' })).toBe('https://daggerok.github.io/investments/#stocks/ticker=BRK-B');
  expect(fundamentalsUrl({ symbol: 'O', securityType: 'Other', securitySubType: 'REIT' })).toBe('https://daggerok.github.io/investments/#stocks/ticker=O');
  expect(fundamentalsUrl({ symbol: 'VOO', securityType: 'Exchange Traded' })).toBeNull();
  expect(fundamentalsUrl({ symbol: 'FXAIX', securityType: 'Mutual Fund' })).toBeNull();
  expect(fundamentalsUrl({ symbol: '', securityType: 'Equity' })).toBeNull();
});

test('the window shows the Stocks app alone; an ETF or a fund has the charts only', () => {
  expect(fundamentalsFrame({ symbol: 'BRK/B', securityType: 'Equity' })).toBe('https://daggerok.github.io/Stocks/?embed=1&chart=1&theme=light&lang=en#ticker=BRK-B');
  // Fidelity's BRKB is BRK-B in Stocks (owner 2026-12-08)
  expect(fundamentalsFrame({ symbol: 'BRKB', securityType: 'Equity' })).toBe('https://daggerok.github.io/Stocks/?embed=1&chart=1&theme=light&lang=en#ticker=BRK-B');
  expect(fundamentalsFrame({ symbol: 'KO', securityType: 'Equity' }, true, 'ru')).toBe('https://daggerok.github.io/Stocks/?embed=1&chart=1&theme=dark&lang=ru#ticker=KO');
  expect(fundamentalsFrame({ symbol: 'VOO', securityType: 'Exchange Traded' })).toBeNull();
});

test('chartable: a security row with a ticker, never the cash core, pending lines or text', () => {
  expect(chartable({ symbol: 'AAPL', kind: 'position' })).toBe(true);
  expect(chartable({ symbol: 'VOO' })).toBe(true); // a ticker of a page that knows no row
  expect(chartable({ symbol: 'FXAIX', kind: 'position' })).toBe(true); // a mutual fund: TradingView lists it
  expect(chartable({ symbol: 'BRK/B', kind: 'position' })).toBe(true);
  expect(chartable({ symbol: 'NYSE:TTE' })).toBe(true);
  expect(chartable({ symbol: 'SPAXX**', kind: 'core' })).toBe(false);
  expect(chartable({ symbol: 'SPAXX**' })).toBe(false);
  expect(chartable({ symbol: 'SPAXX', kind: 'core' })).toBe(false);
  expect(chartable({ symbol: '', kind: 'position' })).toBe(false);
  expect(chartable({ symbol: 'Pending activity', kind: 'pending' })).toBe(false);
  expect(chartable({ symbol: 'Pending activity' })).toBe(false);
  expect(chartable({ symbol: '--' })).toBe(false);
});

test('the chart ticker is the Stocks spelling, any security type', () => {
  expect(chartTicker({ symbol: 'BRK/B', kind: 'position' })).toBe('BRK-B');
  expect(chartTicker({ symbol: 'VOO', kind: 'position' })).toBe('VOO');
  expect(chartTicker({ symbol: 'SPAXX**', kind: 'core' })).toBeNull();
});
