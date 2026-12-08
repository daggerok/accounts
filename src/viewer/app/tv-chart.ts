/// <reference lib="esnext" />
import { asPicked } from './multi';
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
// TradingView's tv.js widget (`new TradingView.widget`), not the newer embed script: only tv.js takes the candle colours
// (`overrides`), the embed ignores them (tried 2026-12-03, its docs list no candle colours). Its frame is s.tradingview.com
export const TV_SCRIPT = 'https://s3.tradingview.com/tv.js';

export const asFundView = (v: unknown): FundView => (v === 'chart' ? 'chart' : 'page');
/** the saved intervals in the order picked; a single interval saved before (fundamentalsInterval) becomes a list of one, nothing saved is Daily */
export const asTvIntervals = (v: unknown, old?: unknown): TvInterval[] =>
  Array.isArray(v) ? asPicked(v, TV_INTERVALS) : (TV_INTERVALS as readonly unknown[]).indexOf(old) >= 0 ? [old as TvInterval] : ['D'];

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

/** TradingView writes a class share with a dot (BRK.B); Fidelity has a slash, Stocks a dash */
export const tvSymbol = (ticker: string): string => ticker.trim().toUpperCase().replace(/[/-]/g, '.');

/** the same chart on TradingView itself, for "Open in a new tab" while the chart is shown */
export const tvChartUrl = (ticker: string): string => `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(tvSymbol(ticker))}`;

/**
 * The candles in the owner's colours (2026-12-03: two screenshots, then "for white theme ... not that white candle bullish
 * but same green as on dark", "light and dark theme will have only different down candles colors", "instead of that green
 * color we should pick our colored theme color for bullish candle"): a rising candle is the palette's accent (`--brand`,
 * the colour of the card titles: Fidelity green, Indigo Desk, Ocean blue, each with its dark and light shade), body,
 * outline and wick; a falling one is white in the dark, dark grey with a black outline and wick in the light
 */
export interface CandleColors { up: string; down: string; borderUp: string; borderDown: string; wickUp: string; wickDown: string }
export const DOWN_DARK = '#ffffff';
export const DOWN_LIGHT = { body: '#4a4a4a', line: '#000000' };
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

// No `range` and no memory: each chart opens, and ↻ draws it again, on TradingView's own standard view of its interval,
// the last candle 2 or 3 candles from the price scale (owner 2026-12-03: "we must checge this ... when click here [↻] to
// this"). A `range` (2m, 8m, 33m from the owner's "press + 3 times") fit its span but left about 10 empty candles at the
// right. Without `use_localstorage_for_settings` the widget would keep the last zoom of any chart in its own storage and
// draw every new chart with it, so ↻ could not go back to the standard view; the zoom and position of an open window stay
// for its next open because the closed window is kept drawn (ui/Zoom.tsx keep). The right room and the bar width are not
// ours to set: tv.js passes overrides for them, the chart ignores them (all checked in Chrome 2026-12-03)

/**
 * the widget's settings: our interval, theme, language and card colour; no symbol change, no toolbar (our pills pick the
 * interval), no volume bars (owner 2026-12-03: "I dont want to see volume by default enabled"), the owner's candles.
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
    },
  };
}

/** the card colour behind a chart: the chart's own background and the box it loads in (slate-900 dark, white light) */
export const tvCard = (dark: boolean): string => (dark ? '#0f172a' : '#ffffff');

/**
 * TradingView's frame is white until its page paints (owner 2026-12-04 on a slow connection: "I want if we have dark theme
 * see dark colors initially even if data is loading... so we will always have no white color making our eyes cry, same on
 * light theme"): every frame tv.js puts into `box` stays invisible over the box's card colour until it has loaded, then
 * fades in. `onShown`: called when a frame shows, so the box can drop its loading overlay (ui/FrameLoading.tsx, owner
 * 2026-12-08: "it would be nice to show a spinner"). Returns the stop of the watch
 */
export function hideUntilLoaded(box: HTMLElement, latestMs = TV_SHOW_LATEST_MS, onShown?: () => void): () => void {
  const timers: ReturnType<typeof setTimeout>[] = [];
  const hide = (f: HTMLIFrameElement): void => {
    if (f.dataset.tvShown !== undefined) return;
    f.dataset.tvShown = 'no';
    f.style.opacity = '0';
    f.style.transition = 'opacity 150ms ease-in';
    const show = (): void => {
      if (f.dataset.tvShown === 'yes') return;
      f.dataset.tvShown = 'yes';
      f.style.opacity = '1';
      onShown?.();
    };
    f.addEventListener('load', show, { once: true });
    // a load that never reaches us (seen once in Chrome on the first chart of a page) must not hide the chart for good
    timers.push(setTimeout(show, latestMs));
  };
  const scan = (): void => box.querySelectorAll('iframe').forEach(hide);
  scan();
  const watch = new MutationObserver(scan);
  watch.observe(box, { childList: true, subtree: true });
  return () => { watch.disconnect(); timers.forEach(clearTimeout); };
}

/** the longest a chart's frame stays hidden while it loads */
export const TV_SHOW_LATEST_MS = 8000;

/** tv.js once per page: the same promise for every chart, a failed load is tried again by the next chart */
interface TvWindow { TradingView?: { widget: new (config: Record<string, unknown>) => unknown } }
let loading: Promise<NonNullable<TvWindow['TradingView']>> | null = null;
export function loadTv(doc: Document = document): Promise<NonNullable<TvWindow['TradingView']>> {
  const have = (doc.defaultView as unknown as TvWindow | null)?.TradingView;
  if (have) return Promise.resolve(have);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = doc.createElement('script');
      script.src = TV_SCRIPT;
      script.async = true;
      script.onload = () => { const tv = (doc.defaultView as unknown as TvWindow | null)?.TradingView; if (tv) resolve(tv); else reject(new Error('tv.js loaded without TradingView')); };
      script.onerror = () => reject(new Error('tv.js did not load'));
      doc.head.appendChild(script);
    });
    loading.catch(() => { loading = null; });
  }
  return loading;
}
