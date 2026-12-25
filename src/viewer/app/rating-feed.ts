/// <reference lib="esnext" />
// The universe of the dividend rating (owner 2026-12-21): the whole `api/stocks/criteria.json` of the Stocks app and, for
// the criteria it lacks, the `values` and `rating` parts of the data repo compounders-scores (the parts that hold the fields asked, so an older index without `rating` still gives the rest), both on the origin https://daggerok.github.io.
// Not the held symbols: every dividend payer of the files (`payersOf`). Read only while the page is open, at most every 6 hours, the slim result
// (only the fields the rating reads) kept in the viewer's IndexedDB database `accounts` under its own key. A file that does not
// answer leaves what it gave before and both are asked again in 10 minutes; nothing at all reads as empty, quietly
import { joinParts, loadDataset } from 'scores-core/loader';
import { COMPOUNDERS_ITEM } from '../../shared/compounders';
import { createStore, type Store } from '../../shared/store';
import { cacheGet, cacheSet } from './cache';
import { compoundersBases } from './compounders-feed';
import { COMPOUNDERS_FIELDS, payersOf, stocksOf, type RatingStock } from './dividend-rating';
import { FEED_GAP_MS, FEED_RETRY_MS, getJson, type Fetcher } from './feeds';
import { STOCKS_CRITERIA_URL } from './criteria-feed';

export const RATING_CACHE_KEY = 'dividend-rating';
export const RATING_CACHE_V = 5;
export interface RatingState { loadedAt: number; stocks: RatingStock[] }

export const here = (): string | undefined => (typeof location !== 'undefined' && /^https?:/.test(location.href) ? location.href : undefined);

/** The stocks with the compounders fields of the earlier copy, by ticker: the compounders part did not answer */
function withEarlier(stocks: RatingStock[], prev: RatingState | null): RatingStock[] {
  const before = new Map((prev?.stocks ?? []).map((s) => [s.ticker, s.values] as const));
  return stocks.map((s) => {
    const old = before.get(s.ticker);
    if (!old) return s;
    const values = { ...s.values };
    COMPOUNDERS_FIELDS.forEach((f) => { values[f] = old[f] ?? null; });
    return { ...s, values };
  });
}

/** Reads both files at once; the criteria file is the base (without it the earlier state stays), the compounders part only adds fields (without it the earlier fields stay). A part that did not answer is asked again in 10 minutes */
export async function loadRating(fetcher: Fetcher, now: number, prev: RatingState | null, bases: string[] = compoundersBases()): Promise<RatingState | null> {
  const [json, loaded] = await Promise.all([
    getJson(STOCKS_CRITERIA_URL, fetcher),
    loadDataset(bases, COMPOUNDERS_ITEM, { fields: COMPOUNDERS_FIELDS }, (u, init) => fetcher(u, { ...init, cache: 'no-cache' }), 30000, here()).catch(() => null),
  ]);
  const stocks = json === undefined ? [] : payersOf(stocksOf(json, loaded ? joinParts(loaded) : null));
  const soon = now - FEED_GAP_MS + FEED_RETRY_MS;
  if (!stocks.length) return prev && prev.stocks.length ? { loadedAt: soon, stocks: prev.stocks } : null;
  if (!loaded && bases.length) return { loadedAt: soon, stocks: withEarlier(stocks, prev) };
  return { loadedAt: now, stocks };
}

export const ratingToJson = (s: RatingState): string => JSON.stringify({ v: RATING_CACHE_V, ...s });
export function ratingFromJson(text: string | null): RatingState | null {
  try {
    const d = JSON.parse(text ?? '') as { v?: unknown; loadedAt?: unknown; stocks?: unknown } | null;
    if (!d || d.v !== RATING_CACHE_V || typeof d.loadedAt !== 'number' || !Array.isArray(d.stocks)) return null;
    const stocks = d.stocks.filter((x): x is RatingStock => !!x && typeof x === 'object' && typeof (x as RatingStock).ticker === 'string' && typeof (x as RatingStock).values === 'object');
    return { loadedAt: d.loadedAt, stocks: payersOf(stocks) }; // a copy kept before the payers rule holds every stock
  } catch {
    return null;
  }
}

/** a feed of the whole universe: the live state and its load when one is due */
export interface UniverseFeed<S> { store: Store<S | null>; ensure: (fetcher?: Fetcher, now?: number) => Promise<void> }
/** one loader for every universe (this rating, app/quality-feed.ts): the copy of the browser first, then a load at most every 6 hours, one at a time */
export function createUniverseFeed<S extends { loadedAt: number }>(key: string, load: (fetcher: Fetcher, now: number, prev: S | null) => Promise<S | null>, toJson: (s: S) => string, fromJson: (text: string | null) => S | null): UniverseFeed<S> {
  const store = createStore<S | null>(null);
  let restoring: Promise<void> | null = null;
  const restore = (): Promise<void> => {
    if (!restoring) restoring = cacheGet(key).then((raw) => { const s = fromJson(raw); if (s && !store.get()) store.set(s); }, () => undefined);
    return restoring;
  };
  let loading: Promise<void> | null = null;
  const ensure = async (fetcher: Fetcher = (i, init) => fetch(i, init), now: number = Date.now()): Promise<void> => {
    await restore();
    const cur = store.get();
    if (loading || (cur && now - cur.loadedAt < FEED_GAP_MS && now - cur.loadedAt >= 0)) return loading ?? undefined;
    loading = load(fetcher, now, cur).then((s) => {
      if (!s) return;
      store.set(s);
      void cacheSet(key, toJson(s));
    }).finally(() => { loading = null; });
    return loading;
  };
  return { store, ensure };
}
export type RatingFeed = UniverseFeed<RatingState>;
export const createRatingFeed = (): RatingFeed => createUniverseFeed<RatingState>(RATING_CACHE_KEY, (fetcher, now, prev) => loadRating(fetcher, now, prev), ratingToJson, ratingFromJson);
export const RATING = createRatingFeed();
