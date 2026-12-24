/// <reference lib="esnext" />
// The published feeds of the held symbols, one loader for every kind (owner 2026-12-06 price ranges, 2026-12-07 candles):
// the Stocks app and the ETF brands publish `api/<feed>/<file>` on the same origin as this viewer (https://daggerok.github.io,
// CSP connect-src 'self'). The hub's index (api/feeds/index.json, symbol -> brands, owner 2026-12-08 PERF4) says which brand
// files hold a held symbol: only those are read, plus Stocks always; without a fresh index (missing, unreadable, older than
// 7 days) the hub's brands.json lists the brands and every brand file is read, as before. Read only while something shows
// the data, at most every 6 hours; the entries of the held symbols are kept in the viewer's IndexedDB database `accounts` (app/cache.ts) under
// the kind's own key. A file that is not there yet (a brand before its rollout answers 404) or fails reads as empty,
// quietly: its cells say "--". The kinds: app/price-ranges.ts (ranges.json), app/price-candles.ts (candles.json)
import type { Position } from '../../shared/model';
import { createStore, type Store } from '../../shared/store';
import { kindOf } from '../../shared/security-kind';
import { rangeTickers, type RangeSource } from '../../shared/price-ranges';
import { cacheGet, cacheSet } from './cache';
import { ETFS_URL, STOCKS_URL } from './fundamentals';

/** a brand of the ETFs hub: its repo (the Pages folder) and its feed (api/<slug>) */
interface Brand { repo: string; slug: string }
/** what a load gave: the entries of the held symbols by source, and what the next load goes by */
export interface FeedState<E> {
  bySource: { stocks: Record<string, E>; etfs: Record<string, E> };
  loadedAt: number; // ms
  failed: string[]; // the files that failed or are not there yet
  brands: Brand[]; // the brands of that load: the list used when the hub's brands.json fails next time
  asked: string[]; // the held symbols that load looked for: a symbol bought later is looked for soon (feedDue)
  from?: Record<string, string>; // the file each entry of `etfs` came from: what a file that fails next time keeps
  read?: FeedRead; // what that load read (the log line)
}
/** the feed files a load read (Stocks and brands) of all it could read, and the hub index it went by (its asOf) or null */
export interface FeedRead { files: number; of: number; index: string | null; gap?: number }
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
/** the hub's symbol -> brands index of the feeds (pattern price-ranges-feed, section Index), rebuilt by every hub deploy */
export const INDEX_URL = `${ETFS_URL}api/feeds/index.json`;
export const INDEX_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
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

/** the hub index as the loader uses it */
export interface FeedIndex { asOf: string; brands: Brand[]; missing: string[]; sources: Record<string, string[]> }

/**
 * The hub index when it is usable at `now`: schema 1, `asOf` at most 7 days old, at least one brand; anything else is null
 * and the loader reads every brand. Brands and symbols with unsafe names are dropped, a source naming no listed brand too
 */
export function parseFeedIndex(json: unknown, now: number): FeedIndex | null {
  if (!json || typeof json !== 'object') return null;
  const d = json as { schemaVersion?: unknown; asOf?: unknown; brands?: unknown; missing?: unknown; sources?: unknown };
  if (d.schemaVersion !== 1 || typeof d.asOf !== 'string') return null;
  const at = Date.parse(d.asOf);
  if (!Number.isFinite(at) || now - at > INDEX_MAX_AGE_MS) return null;
  if (!d.brands || typeof d.brands !== 'object' || Array.isArray(d.brands)) return null;
  if (!d.sources || typeof d.sources !== 'object' || Array.isArray(d.sources)) return null;
  const map = d.brands as Record<string, unknown>;
  const brands = parseBrands(Object.keys(map).map((repo) => ({ repo, slug: map[repo] })));
  if (!brands.length) return null;
  const known = new Set(brands.map((b) => b.repo));
  const missing = Array.isArray(d.missing) ? d.missing.filter((r): r is string => typeof r === 'string' && known.has(r)) : [];
  const raw = d.sources as Record<string, unknown>;
  const sources: Record<string, string[]> = {};
  Object.keys(raw).forEach((sym) => {
    const list = raw[sym];
    if (!NAME.test(sym) || !Array.isArray(list)) return;
    const repos = list.filter((r): r is string => typeof r === 'string' && known.has(r));
    if (repos.length) sources[sym] = repos;
  });
  return { asOf: d.asOf, brands, missing, sources };
}

/** the brands to read for the held symbols: those the index lists for any spelling of one, plus its missing ones; index order */
export function indexedBrands(index: FeedIndex, symbols: string[]): Brand[] {
  const wanted = new Set<string>(index.missing);
  symbols.forEach((s) => rangeTickers(s).forEach((n) => (index.sources[n] ?? []).forEach((r) => wanted.add(r))));
  return index.brands.filter((b) => wanted.has(b.repo));
}

export type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;
/** a JSON file, or undefined when it is missing, broken, slow or the network fails */
export async function getJson(url: string, fetcher: Fetcher): Promise<unknown> {
  try {
    const res = await fetcher(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    return res.ok ? await res.json() : undefined;
  } catch {
    return undefined;
  }
}

/** the entries of the held symbols only, under any spelling a symbol is looked up by (shared/price-ranges.ts rangeTickers); an entry already there stays, `added` hears of each new one */
function keepOf<E>(symbols: string[]) {
  const wanted = new Set<string>();
  symbols.forEach((s) => rangeTickers(s).forEach((n) => wanted.add(n)));
  return (all: Record<string, E>, into: Record<string, E>, added?: (k: string) => void): void => {
    Object.keys(all).forEach((k) => { if (wanted.has(k) && !into[k]) { into[k] = all[k]!; added?.(k); } });
  };
}

/**
 * The hub index, read once for every kind loading within 10 minutes with the same fetcher (the ranges and the candles
 * load together): one request, not one per kind
 */
let indexRead: { fetcher: Fetcher; at: number; json: Promise<unknown> } | null = null;
function readIndex(fetcher: Fetcher, now: number): Promise<unknown> {
  if (!indexRead || indexRead.fetcher !== fetcher || now < indexRead.at || now - indexRead.at >= FEED_RETRY_MS) indexRead = { fetcher, at: now, json: getJson(INDEX_URL, fetcher) };
  return indexRead.json;
}

/**
 * Reads the files of a kind at once: the Stocks file together with the hub index, then the brand files the index names
 * for the held symbols (without a fresh index the hub's brand list and every brand file), each (the Stocks file together with the hub's brand list, then the brand files), each
 * given 15 s. A failed file is listed in `failed` and keeps the earlier entries that came from it (`from`), so a fund gone
 * from a file that answered is gone; a cache without `from` keeps every earlier entry no file gave. When nothing answered at
 * all, or a file failed otherwise than by not being there (404), the load counts as an old one: tried again in 10 minutes,
 * not in 6 hours
 */
export async function loadFeed<E>(kind: FeedKind<E>, symbols: string[], fetcher: Fetcher = fetch, now: number = Date.now(), prev: FeedState<E> | null = null): Promise<FeedState<E>> {
  const keep = keepOf<E>(symbols);
  const failed: string[] = [];
  const absent = new Set<string>(); // answered 404: not there (yet), no reason to ask again soon
  const read404: Fetcher = async (u, init) => { const res = await fetcher(u, init); if (res.status === 404) absent.add(u); return res; };
  let broken = false; // a file gave no JSON and is not absent: a passing failure
  const stocksAt = stocksUrl(kind.file);
  const stocksFile = getJson(stocksAt, read404);
  const index = parseFeedIndex(await readIndex(fetcher, now), now);
  let brands: Brand[];
  if (index) brands = index.brands;
  else {
    brands = parseBrands(await getJson(BRANDS_URL, fetcher));
    if (!brands.length) { failed.push(BRANDS_URL); brands = prev?.brands ?? []; }
  }
  let files = feedUrls(index ? indexedBrands(index, symbols) : brands, kind.file).slice(1);
  const asked = await Promise.all([stocksFile].concat(files.map((f) => getJson(f.url, read404))));
  let answers = asked;
  let gap = 0;
  if (index && asked[0] !== undefined) {
    // a fund a brand added after the index was built is in no listed brand: read every brand not read yet, for this load only
    const inStocks = kind.parse(asked[0], 'stocks');
    gap = symbols.filter((s) => rangeTickers(s).every((n) => !Object.prototype.hasOwnProperty.call(inStocks, n) && !(index.sources[n] ?? []).length)).length;
    if (gap) {
      const done = new Set(files.map((f) => f.url));
      const rest = feedUrls(index.brands, kind.file).slice(1).filter((f) => !done.has(f.url));
      const more = await Promise.all(rest.map((f) => getJson(f.url, read404)));
      files = files.concat(rest);
      answers = asked.concat(more);
    }
  }
  const stocks: Record<string, E> = {};
  const etfs: Record<string, E> = {};
  const from: Record<string, string> = {};
  let stocksOk = false;
  let etfsOk = !!index && !files.length && !gap; // the index says no held symbol is in a brand: nothing to read is not a failure
  answers.forEach((json, i) => {
    const url = i === 0 ? stocksAt : files[i - 1]!.url;
    if (json === undefined && !absent.has(url)) broken = true;
    const parsed = json === undefined ? null : kind.parse(json, i === 0 ? 'stocks' : 'etfs');
    // a foreign shape reads as no file: the parser gives no entries for it, a real feed has its entries object
    if (!parsed || (!Object.keys(parsed).length && !(json && typeof json === 'object' && kind.doc in json))) { failed.push(url); return; }
    if (i === 0) { stocksOk = true; keep(parsed, stocks); } else { etfsOk = true; keep(parsed, etfs, (k) => { from[k] = url; }); }
  });
  if (!stocksOk && prev) keep(prev.bySource.stocks, stocks);
  if (prev) {
    const old = prev.bySource.etfs;
    const origin = prev.from ?? {};
    const failedEtf = failed.some((u) => u !== stocksAt && u !== BRANDS_URL);
    const stays = (k: string): boolean => !etfsOk || (failedEtf && (!origin[k] || failed.indexOf(origin[k]!) >= 0));
    keep(Object.fromEntries(Object.entries(old).filter(([k]) => stays(k))), etfs, (k) => { if (origin[k]) from[k] = origin[k]!; });
  }
  const loadedAt = (stocksOk || etfsOk) && !broken ? now : now - FEED_GAP_MS + FEED_RETRY_MS;
  const read: FeedRead = { files: files.length + 1, of: brands.length + 1, index: index ? index.asOf : null };
  if (gap) read.gap = gap;
  return { bySource: { stocks, etfs }, loadedAt, failed, brands, asked: symbols.slice(), from, read };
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
  return JSON.stringify({ v: 1, loadedAt: s.loadedAt, failed: s.failed, brands: s.brands, asked: s.asked, from: s.from, read: s.read, stocks: kind.toFeed(s.bySource.stocks), etfs: kind.toFeed(s.bySource.etfs) });
}
export function feedFromJson<E>(kind: FeedKind<E>, text: string | null): FeedState<E> | null {
  try {
    const d = JSON.parse(text ?? '') as { v?: unknown; loadedAt?: unknown; failed?: unknown; brands?: unknown; asked?: unknown; from?: unknown; read?: unknown; stocks?: unknown; etfs?: unknown };
    if (!d || d.v !== 1 || typeof d.loadedAt !== 'number' || !Number.isFinite(d.loadedAt)) return null;
    const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []);
    const state: FeedState<E> = { bySource: { stocks: kind.parse(d.stocks, 'stocks'), etfs: kind.parse(d.etfs, 'etfs') }, loadedAt: d.loadedAt, failed: strings(d.failed), brands: parseBrands(d.brands), asked: strings(d.asked) };
    if (d.from && typeof d.from === 'object' && !Array.isArray(d.from)) state.from = Object.fromEntries(Object.entries(d.from).filter((e): e is [string, string] => typeof e[1] === 'string'));
    const r = d.read as Partial<FeedRead> | undefined;
    if (r && typeof r.files === 'number' && typeof r.of === 'number' && (typeof r.index === 'string' || r.index === null)) {
      state.read = { files: r.files, of: r.of, index: r.index };
      if (typeof r.gap === 'number' && r.gap > 0) state.read.gap = r.gap;
    }
    return state;
  } catch {
    return null;
  }
}

/** the log line of a load: how many feed files it read and by what */
export function feedLog<E>(kind: FeedKind<E>, s: FeedState<E>): string {
  const r = s.read;
  if (!r) return `accounts feeds: ${kind.file} loaded`;
  return `accounts feeds: ${kind.file} from ${r.files} of ${r.of} sources (${r.index ? `hub index of ${r.index}` : 'no fresh hub index: every brand'}${r.gap ? `; ${r.gap} held symbols not in the index, read every brand` : ''})`;
}

/** the browser's fetch, one function for every load, so the kinds share one index read (readIndex) */
const netFetch: Fetcher = (input, init) => fetch(input, init);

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
  const ensure = async (symbols: string[], fetcher: Fetcher = netFetch, now: number = Date.now()): Promise<void> => {
    await restore();
    if (loading || !feedDue(store.get(), symbols, now)) return loading ?? undefined;
    loading = loadFeed(kind, symbols, fetcher, now, store.get()).then((s) => { console.info(feedLog(kind, s)); store.set(s); void cacheSet(kind.cacheKey, feedToJson(kind, s)); }).finally(() => { loading = null; });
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

/**
 * The symbols a feed is asked for: every held stock and ETF over all accounts, so a switch of the accounts shown asks for
 * nothing new. Mutual funds and cash (kindOf 'other') are in no published feed (the userscript reads their history into the
 * sheet), so they are not asked for and never count as missing from the hub index
 */
export const heldSymbols = (ps: readonly Position[]): string[] => Array.from(new Set(ps.filter((p) => p.kind === 'position' && p.symbol && kindOf(p) !== 'other').map((p) => p.symbol))).sort();

/**
 * The held stocks and ETFs no published feed has (owner 2026-12-08: their candle columns said "--"): looked for by every
 * loaded kind (ranges, candles) under every spelling, a symbol missing from either kind counts. Only what a load looked
 * for (`asked`) is judged; with no load yet the answer is null (nothing known, nothing to hand over)
 */
export function feedless(symbols: readonly string[], states: ReadonlyArray<FeedState<unknown> | null>): string[] | null {
  const loaded = states.filter((s): s is FeedState<unknown> => !!s);
  if (!loaded.length) return null;
  const has = (src: Record<string, unknown>, s: string): boolean => rangeTickers(s).some((n) => Object.prototype.hasOwnProperty.call(src, n));
  return symbols.filter((s) => loaded.some((st) => st.asked.indexOf(s) >= 0 && !has(st.bySource.stocks, s) && !has(st.bySource.etfs, s))).slice().sort();
}
