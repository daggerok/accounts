/// <reference lib="esnext" />
// The published feeds of the held symbols, one loader for every kind (owner 2026-12-06 price ranges, 2026-12-07 candles):
// the Stocks app and the ETF brands publish `api/<feed>/<file>` on the same origin as this viewer (https://daggerok.github.io,
// CSP connect-src 'self'); the hub's brands.json lists the brands. Read only while something shows the data, at most every
// 6 hours; the entries of the held symbols are kept in the viewer's IndexedDB database `accounts` (app/cache.ts) under
// the kind's own key. A file that is not there yet (a brand before its rollout answers 404) or fails reads as empty,
// quietly: its cells say "--". The kinds: app/price-ranges.ts (ranges.json), app/price-candles.ts (candles.json)
import type { Position } from '../../shared/model';
import { createStore, type Store } from '../../shared/store';
import { rangeTickers, type RangeSource } from '../../shared/price-ranges';
import { cacheGet, cacheSet } from './cache';
import { ETFS_URL, STOCKS_URL } from './fundamentals';

/** a brand of the ETFs hub: its repo (the Pages folder) and its feed (api/<slug>) */
export interface Brand { repo: string; slug: string }
/** what a load gave: the entries of the held symbols by source, and what the next load goes by */
export interface FeedState<E> {
  bySource: { stocks: Record<string, E>; etfs: Record<string, E> };
  loadedAt: number; // ms
  failed: string[]; // the files that failed or are not there yet
  brands: Brand[]; // the brands of that load: the list used when the hub's brands.json fails next time
  asked: string[]; // the held symbols that load looked for: a symbol bought later is looked for soon (feedDue)
}
/** one kind of feed: its file name, the key of its entries in the file, its cache key and its parser */
export interface FeedKind<E> {
  file: string;
  doc: string;
  cacheKey: string; // inside the database `accounts`: namespaced by it (rule shared-origin-storage)
  parse: (json: unknown, source: RangeSource) => Record<string, E>;
  /** the entries in the file's own shape (the cache keeps them so and reads them back through `parse`) */
  toFeed: (entries: Record<string, E>) => unknown;
}

export const BRANDS_URL = `${ETFS_URL}brands.json`;
export const FEED_GAP_MS = 6 * 60 * 60 * 1000;
export const FEED_RETRY_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 15000;
const NAME = /^[A-Za-z0-9._-]+$/;

/** the Stocks app's file of a kind */
export const stocksUrl = (file: string): string => `${STOCKS_URL}api/stocks/${file}`;

/** the brands of the hub's brands.json (`repo`, `slug`): a 30th brand needs no change here; anything else gives none */
export function parseBrands(json: unknown): Brand[] {
  if (!Array.isArray(json)) return [];
  return json.filter((b): b is Brand => !!b && typeof b === 'object' && typeof (b as Brand).repo === 'string' && typeof (b as Brand).slug === 'string' && NAME.test((b as Brand).repo) && NAME.test((b as Brand).slug))
    .map((b) => ({ repo: b.repo, slug: b.slug }));
}

/** the files to read: the Stocks one first, then one per brand */
export function feedUrls(brands: Brand[], file: string): Array<{ url: string; source: RangeSource }> {
  return [{ url: stocksUrl(file), source: 'stocks' as RangeSource }].concat(brands.map((b) => ({ url: `https://daggerok.github.io/${b.repo}/api/${b.slug}/${file}`, source: 'etfs' as RangeSource })));
}

export type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;
/** a JSON file, or undefined when it is missing, broken, slow or the network fails */
async function getJson(url: string, fetcher: Fetcher): Promise<unknown> {
  try {
    const res = await fetcher(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    return res.ok ? await res.json() : undefined;
  } catch {
    return undefined;
  }
}

/** the entries of the held symbols only, under any spelling a symbol is looked up by (shared/price-ranges.ts rangeTickers) */
function keepOf<E>(symbols: string[]) {
  const wanted = new Set<string>();
  symbols.forEach((s) => rangeTickers(s).forEach((n) => wanted.add(n)));
  return (all: Record<string, E>, into: Record<string, E>): void => {
    Object.keys(all).forEach((k) => { if (wanted.has(k) && !into[k]) into[k] = all[k]!; });
  };
}

/**
 * Reads every file of a kind at once (the Stocks file together with the hub's brand list, then the brand files), each
 * given 15 s. A failed file is listed in `failed` and keeps the earlier entries of its source when no file of that source
 * answered. When nothing answered at all the load counts as an old one, so it is tried again in 10 minutes, not in 6 hours
 */
export async function loadFeed<E>(kind: FeedKind<E>, symbols: string[], fetcher: Fetcher = fetch, now: number = Date.now(), prev: FeedState<E> | null = null): Promise<FeedState<E>> {
  const keep = keepOf<E>(symbols);
  const failed: string[] = [];
  const stocksAt = stocksUrl(kind.file);
  const stocksFile = getJson(stocksAt, fetcher);
  const brandList = await getJson(BRANDS_URL, fetcher);
  let brands = parseBrands(brandList);
  if (!brands.length) { failed.push(BRANDS_URL); brands = prev?.brands ?? []; }
  const files = feedUrls(brands, kind.file).slice(1);
  const answers = await Promise.all([stocksFile].concat(files.map((f) => getJson(f.url, fetcher))));
  const stocks: Record<string, E> = {};
  const etfs: Record<string, E> = {};
  let stocksOk = false;
  let etfsOk = false;
  answers.forEach((json, i) => {
    const url = i === 0 ? stocksAt : files[i - 1]!.url;
    const parsed = json === undefined ? null : kind.parse(json, i === 0 ? 'stocks' : 'etfs');
    // a foreign shape reads as no file: the parser gives no entries for it, a real feed has its entries object
    if (!parsed || (!Object.keys(parsed).length && !(json && typeof json === 'object' && kind.doc in json))) { failed.push(url); return; }
    if (i === 0) { stocksOk = true; keep(parsed, stocks); } else { etfsOk = true; keep(parsed, etfs); }
  });
  if (!stocksOk && prev) keep(prev.bySource.stocks, stocks);
  if (!etfsOk && prev) keep(prev.bySource.etfs, etfs);
  const loadedAt = stocksOk || etfsOk ? now : now - FEED_GAP_MS + FEED_RETRY_MS;
  return { bySource: { stocks, etfs }, loadedAt, failed, brands, asked: symbols.slice() };
}

/** a load is due: never loaded, 6 hours old, or 10 minutes old while a held symbol was not looked for yet (bought since) */
export function feedDue<E>(state: FeedState<E> | null, symbols: string[], now: number): boolean {
  if (!state) return true;
  const age = now - state.loadedAt;
  if (age >= FEED_GAP_MS || age < 0) return true;
  return age >= FEED_RETRY_MS && symbols.some((s) => state.asked.indexOf(s) < 0);
}

/** the state as the cache keeps it: each source in the file's format, read back through the same checks as a file */
export function feedToJson<E>(kind: FeedKind<E>, s: FeedState<E>): string {
  return JSON.stringify({ v: 1, loadedAt: s.loadedAt, failed: s.failed, brands: s.brands, asked: s.asked, stocks: kind.toFeed(s.bySource.stocks), etfs: kind.toFeed(s.bySource.etfs) });
}
export function feedFromJson<E>(kind: FeedKind<E>, text: string | null): FeedState<E> | null {
  try {
    const d = JSON.parse(text ?? '') as { v?: unknown; loadedAt?: unknown; failed?: unknown; brands?: unknown; asked?: unknown; stocks?: unknown; etfs?: unknown };
    if (!d || d.v !== 1 || typeof d.loadedAt !== 'number' || !Number.isFinite(d.loadedAt)) return null;
    const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []);
    return { bySource: { stocks: kind.parse(d.stocks, 'stocks'), etfs: kind.parse(d.etfs, 'etfs') }, loadedAt: d.loadedAt, failed: strings(d.failed), brands: parseBrands(d.brands), asked: strings(d.asked) };
  } catch {
    return null;
  }
}

/** the live state of a kind: its store, filled from the cache once a page, then by loads when due (one at a time) */
export interface Feed<E> { kind: FeedKind<E>; store: Store<FeedState<E> | null>; restore: () => Promise<void>; ensure: (symbols: string[], fetcher?: Fetcher, now?: number) => Promise<void> }
export function createFeed<E>(kind: FeedKind<E>): Feed<E> {
  const store = createStore<FeedState<E> | null>(null);
  let restoring: Promise<void> | null = null;
  const restore = (): Promise<void> => {
    if (!restoring) restoring = cacheGet(kind.cacheKey).then((raw) => { const s = feedFromJson(kind, raw); if (s && !store.get()) store.set(s); }, () => undefined);
    return restoring;
  };
  let loading: Promise<void> | null = null;
  const ensure = async (symbols: string[], fetcher: Fetcher = (input, init) => fetch(input, init), now: number = Date.now()): Promise<void> => {
    await restore();
    if (loading || !feedDue(store.get(), symbols, now)) return loading ?? undefined;
    loading = loadFeed(kind, symbols, fetcher, now, store.get()).then((s) => { store.set(s); void cacheSet(kind.cacheKey, feedToJson(kind, s)); }).finally(() => { loading = null; });
    return loading;
  };
  return { kind, store, restore, ensure };
}

/**
 * The positions with one feed's entry put on (`prop`: ranges, candles), picked by `pick` for each security; the same array
 * back when nothing changed, so the tables do not draw again
 */
export function withFeed<K extends 'ranges' | 'candles'>(ps: Position[], prop: K, pick: (p: Position) => Position[K] | null): Position[] {
  let changed = false;
  const out = ps.map((p) => {
    if (p.kind !== 'position') return p;
    const e = pick(p) ?? undefined;
    if (e === p[prop]) return p;
    changed = true;
    const next: Position = { ...p, [prop]: e };
    if (!e) delete next[prop];
    return next;
  });
  return changed ? out : ps;
}

/** the symbols a feed is asked for: every held security over all accounts, so a switch of the accounts shown asks for nothing new */
export const heldSymbols = (ps: readonly Position[]): string[] => Array.from(new Set(ps.filter((p) => p.kind === 'position' && p.symbol).map((p) => p.symbol))).sort();
