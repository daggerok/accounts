/// <reference lib="esnext" />
/**
 * The price chart of the Fundamentals window (owner 2026-12-02: "is it possible for our fundamental window add Monthly,
 * Weekly and Daily charts?", 2026-12-03 chose TradingView's free widget: one PR, every interval; US stock prices in it
 * are delayed, about 15 min, as the exchanges require for free widgets). The window shows either the Stocks ticker page
 * or this chart, the choice and the interval are kept (prefs fundamentalsView, fundamentalsInterval); the widget loads
 * only while the chart is shown. Only the ticker goes to TradingView
 */
export type FundView = 'page' | 'chart';
export const FUND_VIEWS: readonly FundView[] = ['page', 'chart'];
export type TvInterval = 'D' | 'W' | 'M';
export const TV_INTERVALS: readonly TvInterval[] = ['D', 'W', 'M'];
export const TV_SCRIPT = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';

export const asFundView = (v: unknown): FundView => (v === 'chart' ? 'chart' : 'page');
export const asTvInterval = (v: unknown): TvInterval => ((TV_INTERVALS as readonly unknown[]).indexOf(v) >= 0 ? (v as TvInterval) : 'D');

/** TradingView writes a class share with a dot (BRK.B); Fidelity has a slash, Stocks a dash */
export const tvSymbol = (ticker: string): string => ticker.trim().toUpperCase().replace(/[/-]/g, '.');

/** the same chart on TradingView itself, for "Open in a new tab" while the chart is shown */
export const tvChartUrl = (ticker: string): string => `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(tvSymbol(ticker))}`;

/**
 * the widget's settings: our interval, theme, language and card colour; no symbol change, no toolbar (our pills pick the
 * interval), no volume bars (owner 2026-12-03: "I dont want to see volume by default enabled")
 */
export function tvConfig(ticker: string, interval: TvInterval, dark: boolean, language: 'en' | 'ru'): Record<string, unknown> {
  return {
    autosize: true,
    symbol: tvSymbol(ticker),
    interval,
    timezone: 'America/New_York',
    theme: dark ? 'dark' : 'light',
    style: '1',
    locale: language,
    backgroundColor: dark ? '#0f172a' : '#ffffff',
    gridColor: dark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(100, 116, 139, 0.12)',
    hide_top_toolbar: true,
    hide_side_toolbar: true,
    hide_volume: true,
    allow_symbol_change: false,
    save_image: false,
    calendar: false,
    support_host: 'https://www.tradingview.com',
  };
}
