/// <reference lib="esnext" />
import { tvSymbol } from '../../shared/ticker-forms';
import { asPicked } from './multi';
import { isOneOf } from '../../shared/one-of';
/**
 * The price chart of the Fundamentals window (owner 2026-12-02: "is it possible for our fundamental window add Monthly,
 * Weekly and Daily charts?", 2026-12-03 chose TradingView's free widget: one PR, every interval; US stock prices in it
 * are delayed, about 15 min, as the exchanges require for free widgets). The window shows either the Stocks ticker page
 * or this chart, the choice and the intervals are kept (prefs fundamentalsView, fundamentalsIntervals); the widget loads
 * only while the chart is shown. Only the ticker goes to TradingView. Several intervals at once (owner 2026-12-03: "if I
 * selected D and M i see both", "order should be M W D"): one chart each, side by side, on a phone one under another
 */
export type FundView = 'page' | 'chart';
// the chart first (owner 2026-12-03: "switch Fundamentals and Chart")
export const FUND_VIEWS: readonly FundView[] = ['chart', 'page'];
export type TvInterval = 'D' | 'W' | 'M';
export const TV_INTERVALS: readonly TvInterval[] = ['M', 'W', 'D'];
// TradingView's advanced chart widget, the frame tv.js (`new TradingView.widget`) would make, not the newer embed script:
// only this widget takes the candle colours (`overrides`), the embed ignores them (tried 2026-12-03, its docs list no
// candle colours). Since 2026-12-08 (architect review SEC1, owner answer a) the page builds the frame's address itself
// (`tvFrameUrl`) and tv.js no longer runs here: a third-party script in the viewer could read the Google token and the
// logins typed into ⚙️ Settings. The frame is another site's, it reads nothing of this page
const TV_FRAME = 'https://s.tradingview.com/widgetembed/';

export const asFundView = (v: unknown): FundView => (v === 'chart' ? 'chart' : 'page');
/** the saved intervals in the order picked; a single interval saved before (fundamentalsInterval) becomes a list of one, nothing saved is Daily */
export const asTvIntervals = (v: unknown, old?: unknown): TvInterval[] =>
  Array.isArray(v) ? asPicked(v, TV_INTERVALS) : isOneOf(TV_INTERVALS, old) ? [old] : ['D'];

/**
 * ⤢ on one chart of the window shows only that chart (owner 2026-12-03: "a zoom button for each chart ... if I clicked for
 * right daily one" only Daily, its pill alone on): the intervals become that one, the charts shown before are kept to go
 * back. ⤡ on the single chart brings them back while they still hold it; a choice made on the pills meanwhile wins
 */
export function focusChart(shown: readonly TvInterval[], iv: TvInterval): { intervals: TvInterval[]; before: TvInterval[] } {
  return { intervals: [iv], before: shown.length > 1 ? shown.slice() : [] };
}
/** the charts ⤡ brings back, or null when there is nothing to go back to (one chart shown that was not focused from them) */
export function unfocusChart(shown: readonly TvInterval[], before: readonly TvInterval[]): TvInterval[] | null {
  return shown.length === 1 && before.length > 1 && before.indexOf(shown[0]!) >= 0 ? before.slice() : null;
}

// TradingView's spelling of a ticker: one table with the watchlist (shared/ticker-forms.ts: BRK.B, NYSE:TTE)
export { tvSymbol };

/** the same chart on TradingView itself, for "Open in a new tab" while the chart is shown */
export const tvChartUrl = (ticker: string): string => `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(tvSymbol(ticker))}`;

/**
 * The candles in the owner's colours (2026-12-03: two screenshots, then "for white theme ... not that white candle bullish
 * but same green as on dark", "light and dark theme will have only different down candles colors", "instead of that green
 * color we should pick our colored theme color for bullish candle"): a rising candle is the palette's accent (`--brand`,
 * the colour of the card titles: Fidelity green, Indigo Desk, Ocean blue, each with its dark and light shade), body,
 * outline and wick; a falling one is white in the dark, dark grey with a black outline and wick in the light
 */
interface CandleColors { up: string; down: string; borderUp: string; borderDown: string; wickUp: string; wickDown: string }
const DOWN_DARK = '#ffffff';
const DOWN_LIGHT = { body: '#4a4a4a', line: '#000000' };
export function candleColors(dark: boolean, brand: string): CandleColors {
  return dark
    ? { up: brand, down: DOWN_DARK, borderUp: brand, borderDown: DOWN_DARK, wickUp: brand, wickDown: DOWN_DARK }
    : { up: brand, down: DOWN_LIGHT.body, borderUp: brand, borderDown: DOWN_LIGHT.line, wickUp: brand, wickDown: DOWN_LIGHT.line };
}
/** the palette accent of the page now (index.css `--brand`), Fidelity green when it cannot be read */
export function brandColor(doc: Document | undefined = typeof document === 'undefined' ? undefined : document, dark = false): string {
  const fallback = dark ? '#6abf4b' : '#368727';
  try {
    const v = doc?.defaultView?.getComputedStyle(doc.documentElement).getPropertyValue('--brand').trim();
    return v || fallback;
  } catch {
    return fallback;
  }
}

/** the widget's chart overrides that paint the candles */
export function candleOverrides(c: CandleColors): Record<string, string | boolean> {
  const k = 'mainSeriesProperties.candleStyle.';
  return {
    [`${k}upColor`]: c.up, [`${k}downColor`]: c.down,
    [`${k}drawBorder`]: true, [`${k}borderUpColor`]: c.borderUp, [`${k}borderDownColor`]: c.borderDown,
    [`${k}drawWick`]: true, [`${k}wickUpColor`]: c.wickUp, [`${k}wickDownColor`]: c.wickDown,
  };
}

/**
 * The price scale's Labels menu as the owner set it (2026-12-09, a screenshot of the menu: "make these lables config by
 * default for tradingview charts"): on are the symbol's last price, the high and low price labels and the indicator and
 * financials values; off are the symbol name, the pre, post and night market price (the purple "Overnight" label) and the
 * indicator and financials names. Each key checked in Chrome 2026-12-09 on the frame of `tvFrameUrl`: the menu's tick
 * follows the value both ways. A menu line that reads two keys (the indicators and the financials) gets both.
 * Not here, because the widget takes no override for them and already shows them as the owner wants: "Countdown to bar
 * close" (the widget sets `mainSeriesProperties.showCountdown` false itself after our overrides, true stays off) and "No
 * overlapping labels" (`alignLabels` belongs to each price scale, on by default, `scalesProperties.alignLabels` is
 * ignored). "Symbol previous day close price label" stays off (TradingView's default), the menu greys it out on these
 * intervals. A change made in a chart's own menu lasts until it is drawn again (no `use_localstorage_for_settings`)
 */
export function labelOverrides(): Record<string, boolean> {
  return {
    'scalesProperties.showSymbolLabels': false,
    'scalesProperties.showSeriesLastValue': true,
    'scalesProperties.showPrePostMarketPriceLabel': false,
    'mainSeriesProperties.highLowAvgPrice.highLowPriceLabelsVisible': true,
    'scalesProperties.showStudyPlotLabels': false,
    'scalesProperties.showFundamentalNameLabel': false,
    'scalesProperties.showStudyLastValue': true,
    'scalesProperties.showFundamentalLastValue': true,
  };
}

// No `range` and no memory: each chart opens, and ↻ draws it again, on TradingView's own standard view of its interval,
// the last candle 2 or 3 candles from the price scale (owner 2026-12-03: "we must checge this ... when click here [↻] to
// this"). A `range` (2m, 8m, 33m from the owner's "press + 3 times") fit its span but left about 10 empty candles at the
// right. Without `use_localstorage_for_settings` the widget would keep the last zoom of any chart in its own storage and
// draw every new chart with it, so ↻ could not go back to the standard view; the zoom and position of an open window stay
// for its next open because the closed window is kept drawn (ui/Zoom.tsx keep). The right room and the bar width are not
// ours to set: tv.js passes overrides for them, the chart ignores them (all checked in Chrome 2026-12-03)

/**
 * the widget's settings: our interval, theme, language and card colour; no symbol change, no toolbar (our pills pick the
 * interval), no volume bars (owner 2026-12-03: "I dont want to see volume by default enabled"), the owner's candles and
 * price scale labels.
 * `container`: the id of the box it draws into; `brand`: the palette accent for the rising candles
 */
export function tvConfig(ticker: string, interval: TvInterval, dark: boolean, language: 'en' | 'ru', container: string, brand: string): Record<string, unknown> {
  const card = tvCard(dark);
  const grid = dark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(100, 116, 139, 0.12)';
  return {
    container_id: container,
    autosize: true,
    symbol: tvSymbol(ticker),
    interval,
    timezone: 'America/New_York',
    theme: dark ? 'dark' : 'light',
    style: '1',
    locale: language,
    toolbar_bg: card,
    hide_top_toolbar: true,
    hide_side_toolbar: true,
    hide_volume: true,
    allow_symbol_change: false,
    disabled_features: ['use_localstorage_for_settings'],
    save_image: false,
    overrides: {
      ...candleOverrides(candleColors(dark, brand)),
      'paneProperties.backgroundType': 'solid',
      'paneProperties.background': card,
      'paneProperties.vertGridProperties.color': grid,
      'paneProperties.horzGridProperties.color': grid,
      ...labelOverrides(),
    },
  };
}

/** the card colour behind a chart: the chart's own background and the box it loads in (slate-900 dark, white light) */
export const tvCard = (dark: boolean): string => (dark ? '#0f172a' : '#ffffff');

/**
 * When a chart has really drawn (owner 2026-12-08: "trading view charts we want to have already some preloaded view with
 * spinners, and as data was loaded spinners can be replaced with charts (if its 3 charts then 3 spinners)"). The frame's
 * `load` comes when TradingView's page has loaded, its candles come later: measured 2026-12-08 in Chromium, the frame
 * answers tv.js's `widgetReady` question 0.1 to 1 s after its load on a normal line (4.6 s on a slow one), within 30 ms
 * of its first candle on the canvas. So the page asks the question tv.js asks on the load (s3.tradingview.com/tv.js
 * `postMessageWrapper`, a JSON string; `client_id` is the frame's element id, echoed back) and waits for that answer. For a
 * symbol TradingView does not know there is no answer, the frame posts `{ name: 'tv-widget-no-data', frameElementId }`
 * instead and draws its own note, which is then shown
 */
export const TV_ORIGIN = new URL(TV_FRAME).origin;
const TV_PROVIDER = 'TradingView';

/** the question tv.js puts to its frame on the frame's load, for the frame with element id `clientId` */
export function tvReadyRequest(clientId: string): string {
  return JSON.stringify({ id: 0, type: 'get', name: 'widgetReady', client_id: clientId, data: {}, provider: TV_PROVIDER });
}

/**
 * What a message from a chart frame says about the frame with element id `clientId`: 'drawn' (its answer to the ready
 * question), 'no-data' (an unknown symbol), or null for anything else: another origin than TradingView's, not JSON,
 * another provider, another frame, another name. The caller also checks that it came from its own frame (event.source)
 */
export function tvFrameSignal(data: unknown, origin: string, clientId: string): 'drawn' | 'no-data' | null {
  if (origin !== TV_ORIGIN) return null;
  let m: unknown = data;
  if (typeof data === 'string') {
    try { m = JSON.parse(data); } catch { return null; }
  }
  if (!m || typeof m !== 'object') return null;
  const o = m as { type?: unknown; name?: unknown; client_id?: unknown; provider?: unknown; frameElementId?: unknown };
  if (o.provider === TV_PROVIDER && o.type === 'on' && o.name === 'widgetReady' && o.client_id === clientId) return 'drawn';
  if (o.name === 'tv-widget-no-data' && o.frameElementId === clientId) return 'no-data';
  return null;
}

/**
 * TradingView's frame is white until its page paints (owner 2026-12-04 on a slow connection: "I want if we have dark theme
 * see dark colors initially even if data is loading... so we will always have no white color making our eyes cry, same on
 * light theme"): every frame put into `box` stays invisible over the box's card colour until its chart has drawn (the
 * ready answer above, or the no-data note), then fades in. `onShown`: called when a frame shows, so the box can drop its
 * loading overlay (ui/FrameLoading.tsx, owner 2026-12-08: "it would be nice to show a spinner"). A frame that never says
 * so still shows: `waits.ready` after its load, or `waits.load` after it was put in when no load reaches us (seen once in
 * Chrome on the first chart of a page). Returns the stop of the watch
 */
export function hideUntilLoaded(box: HTMLElement, waits: TvWaits = TV_WAITS, onShown?: () => void): () => void {
  const timers: ReturnType<typeof setTimeout>[] = [];
  const hears: ((e: MessageEvent) => void)[] = [];
  const hide = (f: HTMLIFrameElement): void => {
    if (f.dataset.tvShown !== undefined) return;
    f.dataset.tvShown = 'no';
    f.style.opacity = '0';
    // the fade of everything that waits for a chart (index.css --load-fade: 150 ms, none with reduced motion)
    f.style.transition = 'opacity var(--load-fade, 150ms) ease-in';
    const show = (): void => {
      if (f.dataset.tvShown === 'yes') return;
      f.dataset.tvShown = 'yes';
      f.style.opacity = '1';
      window.removeEventListener('message', hear);
      onShown?.();
    };
    // only this frame's own messages count, and only from TradingView's site (tvFrameSignal)
    const hear = (e: MessageEvent): void => {
      if (e.source && e.source === f.contentWindow && tvFrameSignal(e.data, e.origin, f.id)) show();
    };
    hears.push(hear);
    window.addEventListener('message', hear);
    f.addEventListener('load', () => {
      try { f.contentWindow?.postMessage(tvReadyRequest(f.id), TV_ORIGIN); } catch { /* the wait below shows it */ }
      timers.push(setTimeout(show, waits.ready));
    }, { once: true });
    timers.push(setTimeout(show, waits.load));
  };
  const scan = (): void => box.querySelectorAll('iframe').forEach(hide);
  scan();
  const watch = new MutationObserver(scan);
  watch.observe(box, { childList: true, subtree: true });
  return () => { watch.disconnect(); timers.forEach(clearTimeout); hears.forEach((h) => window.removeEventListener('message', h)); };
}

/**
 * the longest a chart's frame stays hidden: `ready` after its load without the ready answer, `load` after it was put in
 * when no load comes. Measured 2026-12-08 in Chromium with a slow line (300 ms latency, 200 KB/s): the load 9.8 s after
 * the frame was put in, the answer 4.6 s after the load; the 8 s from the start used before showed that chart empty
 */
interface TvWaits { load: number; ready: number }
const TV_WAITS: TvWaits = { load: 20000, ready: 8000 };

/**
 * The address of the chart frame for a `tvConfig`, exactly as tv.js's `generateUrl` (s3.tradingview.com/tv.js, read
 * 2026-12-08) builds it for these settings: the query carries the overrides, the features and the language, the hash the
 * rest as strings. Left out on purpose (SEC7): the page address (`page-uri`) and the `utm_*` marks tv.js adds from
 * `location`. `id`: the frame's element id (`frameElementId`)
 */
export function tvFrameUrl(config: Record<string, unknown>, id: string): string {
  const url = new URL(TV_FRAME);
  url.searchParams.append('hideideas', '1');
  url.searchParams.append('overrides', JSON.stringify(config.overrides ?? {}));
  url.searchParams.append('enabled_features', JSON.stringify(config.enabled_features ?? []));
  url.searchParams.append('disabled_features', JSON.stringify(config.disabled_features ?? []));
  if (config.locale) url.searchParams.append('locale', String(config.locale));
  // tv.js's flags: true is '1', false is the default given ('0') or left out when there is none
  const flag = (v: unknown, off?: string): string | undefined => (v === undefined ? undefined : v ? '1' : off);
  const hash: Record<string, string> = { symbol: String(config.symbol), frameElementId: id, interval: String(config.interval) };
  const put = (k: string, v: unknown): void => {
    const s = typeof v === 'object' && v !== null ? JSON.stringify(v) : v;
    if (s !== undefined && s !== '') hash[k] = String(s);
  };
  put('hide_top_toolbar', flag(config.hide_top_toolbar));
  put('hide_side_toolbar', flag(config.hide_side_toolbar, '0'));
  put('allow_symbol_change', flag(config.allow_symbol_change, '0'));
  put('save_image', flag(config.save_image ?? true, '0'));
  put('studies', []);
  put('theme', config.theme);
  put('style', config.style);
  put('timezone', config.timezone);
  put('hide_volume', flag(config.hide_volume));
  put('studies_overrides', {});
  return `${url.href}#${encodeURIComponent(JSON.stringify(hash))}`;
}
