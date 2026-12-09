/// <reference lib="esnext" />
// The price ranges 1W to 10Y of the held symbols (owner 2026-12-06: range columns in Positions "with the same logic as
// 52W range"): the `ranges.json` files of the Stocks app and the ETF brands, the format of the workspace pattern
// price-ranges-feed and shared/price-ranges.ts, loaded by the shared feed loader (app/feeds.ts: read only while a range
// column is shown, sorted by or filtered, at most every 6 hours, cached in IndexedDB, a missing file quietly empty)
import type { Position } from '../../shared/model';
import { candleToday } from './price-candles';
import { RANGE_WINDOWS, parseRangesFeed, pickEntry, pickRanges, prevCloseOf, splitGuard, type SymbolRanges } from '../../shared/price-ranges';
import { createFeed, stocksUrl, withFeed, type FeedKind, type FeedState } from './feeds';

export type RangesState = FeedState<SymbolRanges>;
export const RANGES_FILE = 'ranges.json';
export const STOCKS_RANGES_URL = stocksUrl(RANGES_FILE);

export const RANGES_KIND: FeedKind<SymbolRanges> = {
  file: RANGES_FILE,
  doc: 'ranges',
  cacheKey: 'price-ranges',
  parse: parseRangesFeed,
  toFeed: (m) => ({ windows: RANGE_WINDOWS, ranges: Object.fromEntries(Object.keys(m).map((k) => [k, { asOf: m[k]!.asOf, close: m[k]!.close, since: m[k]!.since, low: m[k]!.low, high: m[k]!.high }])) }),
};


/**
 * The last day of the newest feed that has the symbol (the price guard of pickEntry applies), undefined when none has it.
 * Asked only when every feed of the symbol is late, so the tooltip can say where the feed ends (review FIN5)
 */
export function feedEnd(symbol: string, lastPrice: number | undefined, sources: ReadonlyArray<Record<string, SymbolRanges> | undefined>, today?: string, prevClose?: number): string | undefined {
  let end: string | undefined;
  const split = splitGuard(lastPrice, prevClose, today);
  sources.forEach((src) => { const e = pickEntry(symbol, lastPrice, [src], split); if (e && (!end || e.asOf > end)) end = e.asOf; });
  return end;
}

/**
 * The positions with their ranges: own feeds first, Fidelity's history (Dataset.ranges, the userscript) last; an entry
 * more than one workday behind the New York session date of `today` is skipped. A position whose every feed is late gets
 * no ranges and `rangesEnd`, the day the newest of them ends (review FIN5). The same array back when nothing changed
 */
export function withRanges(ps: Position[], state: RangesState | null, fidelity?: Record<string, SymbolRanges>, today: string = candleToday()): Position[] {
  const sources = [state?.bySource.stocks, state?.bySource.etfs, fidelity];
  const ranged = withFeed(ps, 'ranges', (p) => pickRanges(p.symbol, p.lastPrice, sources, today, prevCloseOf(p)));
  let changed = false;
  const out = ranged.map((p) => {
    if (p.kind !== 'position') return p;
    const end = p.ranges ? undefined : feedEnd(p.symbol, p.lastPrice, sources, today, prevCloseOf(p));
    if (end === p.rangesEnd) return p;
    changed = true;
    const next: Position = { ...p, rangesEnd: end };
    if (!end) delete next.rangesEnd;
    return next;
  });
  return changed ? out : ranged;
}

/** the ranges of the held symbols, null until the cache or a load gives them (ui/useFeed.ts) */
export const RANGES = createFeed(RANGES_KIND);
