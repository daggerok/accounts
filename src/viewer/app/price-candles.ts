/// <reference lib="esnext" />
// The candles of the held symbols (owner 2026-12-07, plan swing-low-screener: columns PDL % ... PYH %, ATH %, Sweep): the
// `candles.json` files of the Stocks app and the ETF brands, the format of the workspace pattern candles-feed and
// shared/price-candles.ts, loaded by the shared feed loader (app/feeds.ts: read only while a candle column is shown,
// sorted by or filtered, at most every 6 hours, cached in IndexedDB under its own key, a missing file quietly empty)
import type { Position } from '../../shared/model';
import { prevCloseOf } from '../../shared/price-ranges';
import { feedEntry, nyDate, parseCandlesFeed, pickCandles, type SymbolCandles } from '../../shared/price-candles';
import { createFeed, stocksUrl, withFeed, type FeedKind, type FeedState } from './feeds';

export type CandlesState = FeedState<SymbolCandles>;
const CANDLES_FILE = 'candles.json';
export const STOCKS_CANDLES_URL = stocksUrl(CANDLES_FILE);

export const CANDLES_KIND: FeedKind<SymbolCandles> = {
  file: CANDLES_FILE,
  doc: 'candles',
  cacheKey: 'price-candles',
  parse: parseCandlesFeed,
  toFeed: (m) => ({ candles: Object.fromEntries(Object.keys(m).map((k) => [k, feedEntry(m[k]!)])) }),
};

/**
 * The positions with their candles: own feeds first (Stocks, then a brand), Fidelity's own entries (`fidelity`, the
 * userscript, later) last, the 50% guard of the ranges; the same array back when nothing changed
 */
export function withCandles(ps: Position[], state: CandlesState | null, fidelity?: Record<string, SymbolCandles>, today: string = candleToday()): Position[] {
  const sources = [state?.bySource.stocks, state?.bySource.etfs, fidelity];
  return withFeed(ps, 'candles', (p) => pickCandles(p.symbol, p.lastPrice, sources, today, prevCloseOf(p)));
}

/** the candles of the held symbols, null until the cache or a load gives them (ui/useFeed.ts) */
export const CANDLES = createFeed(CANDLES_KIND);

// "today" of the reader rules: the New York date, worked out at most once a minute (a table asks it for every cell);
// tests set their own clock (setCandleClock)
let clock: () => number = () => Date.now();
let memo: { minute: number; day: string } | null = null;
export function candleToday(): string {
  const at = clock();
  const minute = Math.floor(at / 60000);
  if (!memo || memo.minute !== minute) memo = { minute, day: nyDate(at) };
  return memo.day;
}
/** a test's own clock; none = the real one */
export function setCandleClock(now: (() => number) | null): void { clock = now ?? (() => Date.now()); memo = null; }
