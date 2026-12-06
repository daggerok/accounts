/// <reference lib="esnext" />
// The price ranges 1W to 10Y of the held symbols (owner 2026-12-06: range columns in Positions "with the same logic as
// 52W range"). The Stocks app and the ETF brands publish `api/<feed>/ranges.json` on the same origin as this viewer
// (https://daggerok.github.io, CSP connect-src 'self'), the format of the workspace pattern price-ranges-feed and
// shared/price-ranges.ts. Read only while a range column is shown, sorted by or filtered (ui/useRanges.ts), at most every
// 6 hours; the entries of the held symbols are kept in the viewer's IndexedDB database `accounts` (app/cache.ts), a few KB.
// A file that is not there yet (a brand before its rollout answers 404) or fails reads as empty, quietly: its cells say "--"
import type { Position } from '../../shared/model';
import { createStore } from '../../shared/store';
import { RANGE_WINDOWS, parseRangesFeed, pickRanges, rangeTickers, type RangeSource, type SymbolRanges } from '../../shared/price-ranges';
import { cacheGet, cacheSet } from './cache';
import { ETFS_URL, STOCKS_URL } from './fundamentals';

/** a brand of the ETFs hub: its repo (the Pages folder) and its feed (api/<slug>) */
export interface Brand { repo: string; slug: string }
export interface RangesState {
  bySource: { stocks: Record<string, SymbolRanges>; etfs: Record<string, SymbolRanges> };
  loadedAt: number; // ms
  failed: string[]; // the files that failed or are not there yet
  brands: Brand[]; // the brands of that load: the list used when the hub's brands.json fails next time
  asked: string[]; // the held symbols that load looked for: a symbol bought later is looked for soon (rangesDue)
}

export const STOCKS_RANGES_URL = `${STOCKS_URL}api/stocks/ranges.json`;
export const BRANDS_URL = `${ETFS_URL}brands.json`;
export const RANGES_GAP_MS = 6 * 60 * 60 * 1000;
export const RANGES_RETRY_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 15000;
const RANGES_CACHE_KEY = 'price-ranges'; // inside the database `accounts`: namespaced by it (rule shared-origin-storage)
const NAME = /^[A-Za-z0-9._-]+$/;

/** the brands of the hub's brands.json (`repo`, `slug`): a 30th brand needs no change here; anything else gives none */
export function parseBrands(json: unknown): Brand[] {
  if (!Array.isArray(json)) return [];
  return json.filter((b): b is Brand => !!b && typeof b === 'object' && typeof (b as Brand).repo === 'string' && typeof (b as Brand).slug === 'string' && NAME.test((b as Brand).repo) && NAME.test((b as Brand).slug))
    .map((b) => ({ repo: b.repo, slug: b.slug }));
}

/** the files to read: the Stocks one first, then one per brand */
export function feedUrls(brands: Brand[]): Array<{ url: string; source: RangeSource }> {
  return [{ url: STOCKS_RANGES_URL, source: 'stocks' as RangeSource }].concat(brands.map((b) => ({ url: `https://daggerok.github.io/${b.repo}/api/${b.slug}/ranges.json`, source: 'etfs' as RangeSource })));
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
const keepOf = (symbols: string[]) => {
  const wanted = new Set<string>();
  symbols.forEach((s) => rangeTickers(s).forEach((n) => wanted.add(n)));
  return (all: Record<string, SymbolRanges>, into: Record<string, SymbolRanges>): void => {
    Object.keys(all).forEach((k) => { if (wanted.has(k) && !into[k]) into[k] = all[k]!; });
  };
};

/**
 * Reads every file at once (the Stocks file together with the hub's brand list, then the brand files), each given 15 s.
 * A failed file is listed in `failed` and keeps the earlier entries of its source when no file of that source answered.
 * When nothing answered at all the load counts as an old one, so it is tried again in 10 minutes, not in 6 hours
 */
export async function loadRanges(symbols: string[], fetcher: Fetcher = fetch, now: number = Date.now(), prev: RangesState | null = null): Promise<RangesState> {
  const keep = keepOf(symbols);
  const failed: string[] = [];
  const stocksFile = getJson(STOCKS_RANGES_URL, fetcher);
  const brandList = await getJson(BRANDS_URL, fetcher);
  let brands = parseBrands(brandList);
  if (!brands.length) { failed.push(BRANDS_URL); brands = prev?.brands ?? []; }
  const files = feedUrls(brands).slice(1);
  const answers = await Promise.all([stocksFile].concat(files.map((f) => getJson(f.url, fetcher))));
  const stocks: Record<string, SymbolRanges> = {};
  const etfs: Record<string, SymbolRanges> = {};
  let stocksOk = false;
  let etfsOk = false;
  answers.forEach((json, i) => {
    const url = i === 0 ? STOCKS_RANGES_URL : files[i - 1]!.url;
    const parsed = json === undefined ? null : parseRangesFeed(json, i === 0 ? 'stocks' : 'etfs');
    // a foreign shape reads as no file: parseRangesFeed gives no entries for it, a real feed has its `ranges` object
    if (!parsed || (!Object.keys(parsed).length && !(json && typeof json === 'object' && 'ranges' in json))) { failed.push(url); return; }
    if (i === 0) { stocksOk = true; keep(parsed, stocks); } else { etfsOk = true; keep(parsed, etfs); }
  });
  if (!stocksOk && prev) keep(prev.bySource.stocks, stocks);
  if (!etfsOk && prev) keep(prev.bySource.etfs, etfs);
  const loadedAt = stocksOk || etfsOk ? now : now - RANGES_GAP_MS + RANGES_RETRY_MS;
  return { bySource: { stocks, etfs }, loadedAt, failed, brands, asked: symbols.slice() };
}

/** a load is due: never loaded, 6 hours old, or 10 minutes old while a held symbol was not looked for yet (bought since) */
export function rangesDue(state: RangesState | null, symbols: string[], now: number): boolean {
  if (!state) return true;
  const age = now - state.loadedAt;
  if (age >= RANGES_GAP_MS || age < 0) return true;
  return age >= RANGES_RETRY_MS && symbols.some((s) => state.asked.indexOf(s) < 0);
}

/** the positions with their ranges: own feeds first, Fidelity's history (Dataset.ranges, the userscript) last; the same array back when nothing changed */
export function withRanges(ps: Position[], state: RangesState | null, fidelity?: Record<string, SymbolRanges>): Position[] {
  const sources = [state?.bySource.stocks, state?.bySource.etfs, fidelity];
  let changed = false;
  const out = ps.map((p) => {
    if (p.kind !== 'position') return p;
    const r = pickRanges(p.symbol, p.lastPrice, sources) ?? undefined;
    if (r === p.ranges) return p;
    changed = true;
    const next: Position = { ...p, ranges: r };
    if (!r) delete next.ranges;
    return next;
  });
  return changed ? out : ps;
}

/** the state as the cache keeps it: each source in the feed format, read back through the same checks as a feed */
export function rangesToJson(s: RangesState): string {
  const feed = (m: Record<string, SymbolRanges>) => ({ windows: RANGE_WINDOWS, ranges: Object.fromEntries(Object.keys(m).map((k) => [k, { asOf: m[k]!.asOf, close: m[k]!.close, since: m[k]!.since, low: m[k]!.low, high: m[k]!.high }])) });
  return JSON.stringify({ v: 1, loadedAt: s.loadedAt, failed: s.failed, brands: s.brands, asked: s.asked, stocks: feed(s.bySource.stocks), etfs: feed(s.bySource.etfs) });
}
export function rangesFromJson(text: string | null): RangesState | null {
  try {
    const d = JSON.parse(text ?? '') as { v?: unknown; loadedAt?: unknown; failed?: unknown; brands?: unknown; asked?: unknown; stocks?: unknown; etfs?: unknown };
    if (!d || d.v !== 1 || typeof d.loadedAt !== 'number' || !Number.isFinite(d.loadedAt)) return null;
    const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []);
    return { bySource: { stocks: parseRangesFeed(d.stocks, 'stocks'), etfs: parseRangesFeed(d.etfs, 'etfs') }, loadedAt: d.loadedAt, failed: strings(d.failed), brands: parseBrands(d.brands), asked: strings(d.asked) };
  } catch {
    return null;
  }
}

/** the ranges of the held symbols, null until the cache or a load gives them */
export const ranges = createStore<RangesState | null>(null);

let restoring: Promise<void> | null = null;
/** the cached ranges, once per page */
export function restoreRanges(): Promise<void> {
  if (!restoring) restoring = cacheGet(RANGES_CACHE_KEY).then((raw) => { const s = rangesFromJson(raw); if (s && !ranges.get()) ranges.set(s); }, () => undefined);
  return restoring;
}
let loading: Promise<void> | null = null;
/** the cache first, then a load when one is due; one load at a time */
export async function ensureRanges(symbols: string[], fetcher: Fetcher = (input, init) => fetch(input, init), now: number = Date.now()): Promise<void> {
  await restoreRanges();
  if (loading || !rangesDue(ranges.get(), symbols, now)) return loading ?? undefined;
  loading = loadRanges(symbols, fetcher, now, ranges.get()).then((s) => { ranges.set(s); void cacheSet(RANGES_CACHE_KEY, rangesToJson(s)); }).finally(() => { loading = null; });
  return loading;
}
