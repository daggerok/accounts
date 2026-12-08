/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { asFundView, asTvIntervals, brandColor, focusChart, unfocusChart, candleColors, candleOverrides, tvChartUrl, tvConfig, tvSymbol } from './tv-chart';

test('a class share is written with a dot for TradingView', () => {
  expect(tvSymbol('BRK-B')).toBe('NYSE:BRK.B');
  expect(tvSymbol('brk/b')).toBe('NYSE:BRK.B');
  expect(tvSymbol(' AAPL ')).toBe('AAPL');
  expect(tvChartUrl('BRK-B')).toBe('https://www.tradingview.com/chart/?symbol=NYSE%3ABRK.B');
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
  expect(c.symbol).toBe('NYSE:BRK.B');
  expect(c.interval).toBe('W');
  expect(c.theme).toBe('dark');
  expect(c.locale).toBe('ru');
  expect(c.container_id).toBe('tv-1');
  const o = c.overrides as Record<string, unknown>;
  expect(o['paneProperties.background']).toBe('#0f172a');
  expect(c.allow_symbol_change).toBe(false);
  // no volume bars under the price (owner 2026-12-03)
  expect(c.hide_volume).toBe(true);
  // no range: TradingView's own view of the interval, the last candle near the price scale (a range left ~10 empty candles)
  expect('range' in c).toBe(false);
  // no zoom kept by TradingView across charts: every draw and ↻ is the standard view
  expect(c.disabled_features).toEqual(['use_localstorage_for_settings']);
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

test('⤢ shows one chart and remembers the others, ⤡ brings them back while it still fits', () => {
  // three shown, Daily focused: Daily alone, the three kept in their order
  const f = focusChart(['M', 'W', 'D'], 'D');
  expect(f).toEqual({ intervals: ['D'], before: ['M', 'W', 'D'] });
  expect(unfocusChart(f.intervals, f.before)).toEqual(['M', 'W', 'D']);
  // a single chart focused: nothing to go back to
  expect(focusChart(['W'], 'W')).toEqual({ intervals: ['W'], before: [] });
  expect(unfocusChart(['W'], [])).toBeNull();
  // the pills changed meanwhile: two shown now, or another single one that was not among them
  expect(unfocusChart(['D', 'M'], ['M', 'W', 'D'])).toBeNull();
  expect(unfocusChart(['W'], ['M', 'D'])).toBeNull();
});
