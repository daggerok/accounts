/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { asFundView, asTvInterval, tvChartUrl, tvConfig, tvSymbol } from './tv-chart';

test('a class share is written with a dot for TradingView', () => {
  expect(tvSymbol('BRK-B')).toBe('BRK.B');
  expect(tvSymbol('brk/b')).toBe('BRK.B');
  expect(tvSymbol(' AAPL ')).toBe('AAPL');
  expect(tvChartUrl('BRK-B')).toBe('https://www.tradingview.com/chart/?symbol=BRK.B');
});

test('a saved view and interval are read back, anything else gives the ticker page and Daily', () => {
  expect(asFundView('chart')).toBe('chart');
  expect(asFundView('x')).toBe('page');
  expect(asFundView(undefined)).toBe('page');
  expect(asTvInterval('W')).toBe('W');
  expect(asTvInterval('M')).toBe('M');
  expect(asTvInterval('60')).toBe('D');
});

test('the widget follows the interval, theme and language, and never lets the symbol change', () => {
  const c = tvConfig('BRK-B', 'W', true, 'ru');
  expect(c.symbol).toBe('BRK.B');
  expect(c.interval).toBe('W');
  expect(c.theme).toBe('dark');
  expect(c.locale).toBe('ru');
  expect(c.backgroundColor).toBe('#0f172a');
  expect(c.allow_symbol_change).toBe(false);
  // no volume bars under the price (owner 2026-12-03)
  expect(c.hide_volume).toBe(true);
  expect(tvConfig('AAPL', 'D', false, 'en').theme).toBe('light');
});
