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

/**
 * how much history each chart shows when drawn (owner 2026-12-03: "for daily 6 month range zoomed (press + 3 times)", then
 * "lets use for that refresh button 3 times clicked +", showing the view after three clicks on the chart's +): Daily two
 * months, Weekly eight months, Monthly 33 months, the spans of that view; a reload or ↻ draws it so again. Spelled with
 * a small m on purpose: the widget keeps our interval for `2m`, while `6M` (its date-range button) switches the chart to
 * 2 hours and `12M` or `60M` to its own interval (checked in Chrome 2026-12-03)
 */
export const TV_RANGE: Record<TvInterval, string> = { D: '2m', W: '8m', M: '33m' };

/**
 * the widget's settings: our interval, theme, language and card colour; no symbol change, no toolbar (our pills pick the
 * interval), no volume bars (owner 2026-12-03: "I dont want to see volume by default enabled"), the owner's candles.
 * `container`: the id of the box it draws into; `brand`: the palette accent for the rising candles
 */
export function tvConfig(ticker: string, interval: TvInterval, dark: boolean, language: 'en' | 'ru', container: string, brand: string): Record<string, unknown> {
  const card = dark ? '#0f172a' : '#ffffff';
  const grid = dark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(100, 116, 139, 0.12)';
  return {
    container_id: container,
    autosize: true,
    symbol: tvSymbol(ticker),
    interval,
    range: TV_RANGE[interval],
    timezone: 'America/New_York',
    theme: dark ? 'dark' : 'light',
    style: '1',
    locale: language,
    toolbar_bg: card,
    hide_top_toolbar: true,
    hide_side_toolbar: true,
    hide_volume: true,
    allow_symbol_change: false,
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
