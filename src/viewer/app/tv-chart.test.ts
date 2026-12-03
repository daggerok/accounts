/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { asFundView, asTvIntervals, brandColor, candleColors, candleOverrides, tvChartUrl, tvConfig, tvSymbol } from './tv-chart';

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
  // several at once in the order picked; none chosen stays none (the window then shows all three)
  expect(asTvIntervals(['D', 'M'])).toEqual(['D', 'M']);
  expect(asTvIntervals(['M', 'x', 'M'])).toEqual(['M']);
  expect(asTvIntervals([])).toEqual([]);
  // a single interval saved before this change, or nothing: a list of one
  expect(asTvIntervals(undefined, 'W')).toEqual(['W']);
  expect(asTvIntervals(undefined, '60')).toEqual(['D']);
  expect(asTvIntervals(undefined)).toEqual(['D']);
});

test('the widget follows the interval, theme and language, and never lets the symbol change', () => {
  const c = tvConfig('BRK-B', 'W', true, 'ru', 'tv-1', '#6abf4b');
  expect(c.symbol).toBe('BRK.B');
  expect(c.interval).toBe('W');
  expect(c.theme).toBe('dark');
  expect(c.locale).toBe('ru');
  expect(c.container_id).toBe('tv-1');
  const o = c.overrides as Record<string, unknown>;
  expect(o['paneProperties.background']).toBe('#0f172a');
  expect(c.allow_symbol_change).toBe(false);
  // no volume bars under the price (owner 2026-12-03)
  expect(c.hide_volume).toBe(true);
  // drawn as after three clicks on the chart's +: Weekly eight months; the small m keeps our interval (a capital M switches it)
  expect(c.range).toBe('8m');
  expect(tvConfig('AAPL', 'D', true, 'en', 'x', '#000').range).toBe('2m');
  expect(tvConfig('AAPL', 'M', true, 'en', 'x', '#000').range).toBe('33m');
  expect(tvConfig('AAPL', 'D', false, 'en', 'tv-2', '#368727').theme).toBe('light');
});

test('rising candles take the palette accent in both themes, only the falling ones differ', () => {
  const dark = tvConfig('AAPL', 'D', true, 'en', 'x', '#818cf8').overrides as Record<string, unknown>;
  expect(dark['mainSeriesProperties.candleStyle.upColor']).toBe('#818cf8');
  expect(dark['mainSeriesProperties.candleStyle.borderUpColor']).toBe('#818cf8');
  expect(dark['mainSeriesProperties.candleStyle.wickUpColor']).toBe('#818cf8');
  expect(dark['mainSeriesProperties.candleStyle.downColor']).toBe('#ffffff');
  expect(dark['mainSeriesProperties.candleStyle.wickDownColor']).toBe('#ffffff');
  const light = tvConfig('AAPL', 'D', false, 'en', 'x', '#2563eb').overrides as Record<string, unknown>;
  expect(light['mainSeriesProperties.candleStyle.upColor']).toBe('#2563eb');
  expect(light['mainSeriesProperties.candleStyle.wickUpColor']).toBe('#2563eb');
  expect(light['mainSeriesProperties.candleStyle.downColor']).toBe('#4a4a4a');
  expect(light['mainSeriesProperties.candleStyle.borderDownColor']).toBe('#000000');
  expect(light['mainSeriesProperties.candleStyle.wickDownColor']).toBe('#000000');
  // the same accent gives the same rising candle in both themes
  const up = (c: ReturnType<typeof candleColors>) => [c.up, c.borderUp, c.wickUp];
  expect(up(candleColors(true, '#368727'))).toEqual(up(candleColors(false, '#368727')));
  expect(candleOverrides(candleColors(false, '#368727'))['mainSeriesProperties.candleStyle.drawBorder']).toBe(true);
});

test('the accent is read from the page, Fidelity green when there is none', () => {
  expect(brandColor(undefined, false)).toBe('#368727');
  expect(brandColor(undefined, true)).toBe('#6abf4b');
  const doc = { documentElement: {}, defaultView: { getComputedStyle: () => ({ getPropertyValue: () => ' #4f46e5 ' }) } } as unknown as Document;
  expect(brandColor(doc)).toBe('#4f46e5');
});
