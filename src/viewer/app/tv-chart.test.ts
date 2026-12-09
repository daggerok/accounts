/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { asFundView, asTvIntervals, brandColor, focusChart, unfocusChart, candleColors, candleOverrides, labelOverrides, tvChartUrl, tvConfig, tvFrameSignal, tvFrameUrl, tvReadyRequest, tvSymbol, TV_ORIGIN } from './tv-chart';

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

// captured 2026-12-08 from TradingView's own tv.js (`new TradingView.widget(tvConfig(...)).generateUrl()`, page
// https://daggerok.github.io/accounts/, frame id tv-r1): tvFrameUrl must build the same frame without running tv.js
const TVJS_DARK_EN = 'https://s.tradingview.com/widgetembed/?hideideas=1&overrides=%7B%22mainSeriesProperties.candleStyle.upColor%22%3A%22%236abf4b%22%2C%22mainSeriesProperties.candleStyle.downColor%22%3A%22%23ffffff%22%2C%22mainSeriesProperties.candleStyle.drawBorder%22%3Atrue%2C%22mainSeriesProperties.candleStyle.borderUpColor%22%3A%22%236abf4b%22%2C%22mainSeriesProperties.candleStyle.borderDownColor%22%3A%22%23ffffff%22%2C%22mainSeriesProperties.candleStyle.drawWick%22%3Atrue%2C%22mainSeriesProperties.candleStyle.wickUpColor%22%3A%22%236abf4b%22%2C%22mainSeriesProperties.candleStyle.wickDownColor%22%3A%22%23ffffff%22%2C%22paneProperties.backgroundType%22%3A%22solid%22%2C%22paneProperties.background%22%3A%22%230f172a%22%2C%22paneProperties.vertGridProperties.color%22%3A%22rgba%28148%2C+163%2C+184%2C+0.12%29%22%2C%22paneProperties.horzGridProperties.color%22%3A%22rgba%28148%2C+163%2C+184%2C+0.12%29%22%7D&enabled_features=%5B%5D&disabled_features=%5B%22use_localstorage_for_settings%22%5D&locale=en#%7B%22symbol%22%3A%22AAPL%22%2C%22frameElementId%22%3A%22tv-r1%22%2C%22interval%22%3A%22D%22%2C%22hide_top_toolbar%22%3A%221%22%2C%22hide_side_toolbar%22%3A%221%22%2C%22allow_symbol_change%22%3A%220%22%2C%22save_image%22%3A%220%22%2C%22studies%22%3A%22%5B%5D%22%2C%22theme%22%3A%22dark%22%2C%22style%22%3A%221%22%2C%22timezone%22%3A%22America%2FNew_York%22%2C%22hide_volume%22%3A%221%22%2C%22studies_overrides%22%3A%22%7B%7D%22%2C%22utm_source%22%3A%22daggerok.github.io%22%2C%22utm_medium%22%3A%22widget%22%2C%22utm_campaign%22%3A%22chart%22%2C%22utm_term%22%3A%22AAPL%22%2C%22page-uri%22%3A%22daggerok.github.io%2Faccounts%2F%22%7D';
const TVJS_LIGHT_RU = 'https://s.tradingview.com/widgetembed/?hideideas=1&overrides=%7B%22mainSeriesProperties.candleStyle.upColor%22%3A%22%23368727%22%2C%22mainSeriesProperties.candleStyle.downColor%22%3A%22%234a4a4a%22%2C%22mainSeriesProperties.candleStyle.drawBorder%22%3Atrue%2C%22mainSeriesProperties.candleStyle.borderUpColor%22%3A%22%23368727%22%2C%22mainSeriesProperties.candleStyle.borderDownColor%22%3A%22%23000000%22%2C%22mainSeriesProperties.candleStyle.drawWick%22%3Atrue%2C%22mainSeriesProperties.candleStyle.wickUpColor%22%3A%22%23368727%22%2C%22mainSeriesProperties.candleStyle.wickDownColor%22%3A%22%23000000%22%2C%22paneProperties.backgroundType%22%3A%22solid%22%2C%22paneProperties.background%22%3A%22%23ffffff%22%2C%22paneProperties.vertGridProperties.color%22%3A%22rgba%28100%2C+116%2C+139%2C+0.12%29%22%2C%22paneProperties.horzGridProperties.color%22%3A%22rgba%28100%2C+116%2C+139%2C+0.12%29%22%7D&enabled_features=%5B%5D&disabled_features=%5B%22use_localstorage_for_settings%22%5D&locale=ru#%7B%22symbol%22%3A%22NYSE%3ABRK.B%22%2C%22frameElementId%22%3A%22tv-r1%22%2C%22interval%22%3A%22W%22%2C%22hide_top_toolbar%22%3A%221%22%2C%22hide_side_toolbar%22%3A%221%22%2C%22allow_symbol_change%22%3A%220%22%2C%22save_image%22%3A%220%22%2C%22studies%22%3A%22%5B%5D%22%2C%22theme%22%3A%22light%22%2C%22style%22%3A%221%22%2C%22timezone%22%3A%22America%2FNew_York%22%2C%22hide_volume%22%3A%221%22%2C%22studies_overrides%22%3A%22%7B%7D%22%2C%22utm_source%22%3A%22daggerok.github.io%22%2C%22utm_medium%22%3A%22widget%22%2C%22utm_campaign%22%3A%22chart%22%2C%22utm_term%22%3A%22NYSE%3ABRK.B%22%2C%22page-uri%22%3A%22daggerok.github.io%2Faccounts%2F%22%7D';
// what tvFrameUrl leaves out on purpose (SEC7): the page address and the utm marks tv.js takes from location; the price
// scale labels came after the capture (2026-12-09), tv.js puts `overrides` into the query as JSON.stringify of the config's
const UNTRACKED = (url: string): string => {
  const u = new URL(url);
  u.searchParams.set('overrides', JSON.stringify({ ...JSON.parse(u.searchParams.get('overrides')!), ...labelOverrides() }));
  url = u.href;
  const [base, hash] = url.split('#');
  const h = JSON.parse(decodeURIComponent(hash!)) as Record<string, string>;
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'page-uri'].forEach((k) => delete h[k]);
  return `${base}#${encodeURIComponent(JSON.stringify(h))}`;
};

test('the chart frame address is the one tv.js builds for the same settings, without the page address', () => {
  expect(tvFrameUrl(tvConfig('AAPL', 'D', true, 'en', 'tv-r1', '#6abf4b'), 'tv-r1')).toBe(UNTRACKED(TVJS_DARK_EN));
  expect(tvFrameUrl(tvConfig('BRK-B', 'W', false, 'ru', 'tv-r1', '#368727'), 'tv-r1')).toBe(UNTRACKED(TVJS_LIGHT_RU));
  const url = tvFrameUrl(tvConfig('AAPL', 'M', true, 'en', 'x', '#818cf8'), 'x');
  expect(url.startsWith('https://s.tradingview.com/widgetembed/?')).toBe(true);
  expect(url).not.toContain('daggerok');
  expect(url).not.toContain('utm_');
  expect(JSON.parse(decodeURIComponent(url.split('#')[1]!))).toMatchObject({ symbol: 'AAPL', frameElementId: 'x', interval: 'M', theme: 'dark', hide_volume: '1', allow_symbol_change: '0' });
  expect(JSON.parse(new URL(url).searchParams.get('overrides')!)['mainSeriesProperties.candleStyle.upColor']).toBe('#818cf8');
});

test('the charts open with the owner\'s price scale labels (2026-12-09), in both themes', () => {
  const want = {
    // on: the last price, the high and low, the indicator and financials values
    'scalesProperties.showSeriesLastValue': true,
    'mainSeriesProperties.highLowAvgPrice.highLowPriceLabelsVisible': true,
    'scalesProperties.showStudyLastValue': true,
    'scalesProperties.showFundamentalLastValue': true,
    // off: the symbol name, the pre, post and night market price ("Overnight"), the indicator and financials names
    'scalesProperties.showSymbolLabels': false,
    'scalesProperties.showPrePostMarketPriceLabel': false,
    'scalesProperties.showStudyPlotLabels': false,
    'scalesProperties.showFundamentalNameLabel': false,
  };
  expect(labelOverrides()).toEqual(want);
  for (const dark of [true, false]) {
    const c = tvConfig('AAPL', 'D', dark, 'en', 'x', '#6abf4b');
    expect(c.overrides as Record<string, unknown>).toMatchObject(want);
    // and they reach the frame
    expect(JSON.parse(new URL(tvFrameUrl(c, 'x')).searchParams.get('overrides')!)).toMatchObject(want);
  }
  // keys the widget ignores or sets itself are not sent (countdown, no overlapping labels)
  const o = tvConfig('AAPL', 'D', true, 'en', 'x', '#6abf4b').overrides as Record<string, unknown>;
  expect('mainSeriesProperties.showCountdown' in o).toBe(false);
  expect('scalesProperties.alignLabels' in o).toBe(false);
});

test('a message from a chart frame counts only as its own answer to the ready question or its no-data note', () => {
  const TV = 'https://s.tradingview.com';
  const id = 'tv-r1-frame';
  const answer = { id: 0, type: 'on', name: 'widgetReady', client_id: id, provider: 'TradingView' };
  // the answer as the frame sends it (a JSON string; measured 2026-12-08) and as an object
  expect(tvFrameSignal(JSON.stringify(answer), TV, id)).toBe('drawn');
  expect(tvFrameSignal(answer, TV, id)).toBe('drawn');
  // another frame, another site, not JSON, another provider, another name, our own question
  expect(tvFrameSignal(JSON.stringify({ ...answer, client_id: 'tv-r2-frame' }), TV, id)).toBeNull();
  expect(tvFrameSignal(JSON.stringify(answer), 'https://www.tradingview.com', id)).toBeNull();
  expect(tvFrameSignal('{"id":0,"type":"on"', TV, id)).toBeNull();
  expect(tvFrameSignal('widgetReady', TV, id)).toBeNull();
  expect(tvFrameSignal(JSON.stringify({ ...answer, provider: 'Other' }), TV, id)).toBeNull();
  expect(tvFrameSignal(JSON.stringify({ ...answer, name: 'quoteUpdate' }), TV, id)).toBeNull();
  expect(tvFrameSignal(tvReadyRequest(id), TV, id)).toBeNull();
  expect(tvFrameSignal(null, TV, id)).toBeNull();
  expect(tvFrameSignal(42, TV, id)).toBeNull();
  // the frame loaded its page (not the candles yet): not a signal
  expect(tvFrameSignal({ name: 'tv-widget-load', frameElementId: id }, TV, id)).toBeNull();
  // an unknown symbol: the frame's own note, posted as an object
  expect(tvFrameSignal({ name: 'tv-widget-no-data', frameElementId: id }, TV, id)).toBe('no-data');
  expect(tvFrameSignal({ name: 'tv-widget-no-data', frameElementId: 'tv-r2-frame' }, TV, id)).toBeNull();
  expect(TV_ORIGIN).toBe(TV);
});

test('the ready question is the one tv.js asks, in the frame element id', () => {
  expect(JSON.parse(tvReadyRequest('tv-r1-frame'))).toEqual({ id: 0, type: 'get', name: 'widgetReady', client_id: 'tv-r1-frame', data: {}, provider: 'TradingView' });
});
