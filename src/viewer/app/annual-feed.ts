/// <reference lib="esnext" />
// The annual numbers of the held stocks (plan composable-screener, step 4) for the fundamentals rules of the screener: the
// ticker files `tickers/<T>.json` of the data repo compounders-scores, the same bases as app/compounders-feed.ts (the clone
// next to the page first, then https://daggerok.github.io/compounders-scores/api/; `?api=local` or `?api=remote` forces one).
// Read only while a rule that needs them is applied or being edited (ui/useFeed.ts), at most once a day, only for the held
// stocks (a fund has no such numbers), at most 6 files at a time. The cut rows are kept in the viewer's IndexedDB database
// `accounts` under their own key; a file that does not answer leaves its stock without numbers (no data), quietly
import { loadDetail, type Fetcher as CoreFetcher } from 'scores-core/loader';
import type { Position } from '../../shared/model';
import { parseAnnual, type AnnualRows } from '../../shared/annual-rows';
import { COMPOUNDERS_ITEM } from '../../shared/compounders';
import { rangeTickers } from '../../shared/price-ranges';
import { kindOf } from '../../shared/security-kind';
import { createStore, type Store } from '../../shared/store';
import { cacheGet, cacheSet } from './cache';
import { compoundersBases } from './compounders-feed';
import { FEED_RETRY_MS, type Fetcher } from './feeds';

export const ANNUAL_CACHE_KEY = 'annual-rows';
/** the ticker files change once a day at most */
export const ANNUAL_GAP_MS = 24 * 60 * 60 * 1000;
/** the most ticker files asked at the same time */
export const ANNUAL_PARALLEL = 6;
const TIMEOUT_MS = 15000;

export interface AnnualState { loadedAt: number; asked: string[]; entries: Record<string, AnnualRows> }

const here = (): string | undefined => (typeof location !== 'undefined' && /^https?:/.test(location.href) ? location.href : undefined);

/** the held stocks, each once, sorted: the only securities with annual numbers */
export const heldStocks = (ps: readonly Position[]): string[] =>
  Array.from(new Set(ps.filter((p) => p.kind === 'position' && !!p.symbol && kindOf(p) === 'stock').map((p) => p.symbol))).sort();

/** the symbols to read now: all when never read, a day old (or a clock gone back); else the held stocks not asked yet; else none */
export function annualToRead(state: Pick<AnnualState, 'loadedAt' | 'asked'> | null, symbols: readonly string[], now: number): string[] {
  const age = state ? now - state.loadedAt : Infinity;
  if (!state || age >= ANNUAL_GAP_MS || age < 0) return symbols.slice();
  return symbols.filter((s) => state.asked.indexOf(s) < 0);
}

/**
 * Every file past the browser's HTTP cache (Pages answers with max-age=600: the server says 304 when it is the same), and the
 * index of a base asked once for the whole read instead of once a ticker (loadDetail asks it before each file). `reached`: some
 * index answered, so a file that did not is really not there (not a network failure)
 */
export function sharedIndex(fetcher: Fetcher): { fetcher: CoreFetcher; reached: () => boolean } {
  const indexes = new Map<string, Promise<Response>>();
  let reached = false;
  const ask: CoreFetcher = (url, init) => {
    if (!/\/index\.json$/.test(url)) return fetcher(url, { ...init, cache: 'no-cache' });
    let got = indexes.get(url);
    if (!got) {
      got = fetcher(url, { ...init, cache: 'no-cache' }).then((r) => { if (r.ok) reached = true; return r; });
      indexes.set(url, got);
    }
    return got.then((r) => r.clone());
  };
  return { fetcher: ask, reached: () => reached };
}

/** the annual numbers of one stock: the first spelling of its symbol that has a ticker file; null when none does */
export async function annualOf(symbol: string, fetcher: CoreFetcher, bases: string[]): Promise<AnnualRows | null> {
  const names = rangeTickers(symbol);
  for (let i = 0; i < names.length; i += 1) {
    const doc = await loadDetail(bases, COMPOUNDERS_ITEM, names[i]!, fetcher, TIMEOUT_MS, here());
    if (doc) return parseAnnual(doc);
  }
  return null;
}

/** `run` over the items, at most `limit` at a time, the answers in the order of the items */
export async function pooled<T, R>(items: readonly T[], limit: number, run: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next;
      next += 1;
      out[i] = await run(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return out;
}

/**
 * Reads the files of the stocks annualToRead names. A whole read (a day old) keeps only the stocks held now; a read of the
 * stocks bought since adds to the earlier ones. No index answered (offline, the site down): the earlier state stays, a whole
 * read is tried again in 10 minutes
 */
export async function loadAnnual(symbols: string[], fetcher: Fetcher, now: number, prev: AnnualState | null, bases: string[] = compoundersBases()): Promise<AnnualState> {
  const want = annualToRead(prev, symbols, now);
  const whole = want.length === symbols.length;
  if (!want.length) return prev ?? { loadedAt: now, asked: [], entries: {} };
  const shared = sharedIndex(fetcher);
  const got = await pooled(want, ANNUAL_PARALLEL, (s) => annualOf(s, shared.fetcher, bases).catch(() => null));
  if (!shared.reached()) {
    if (!whole && prev) return prev;
    return { loadedAt: now - ANNUAL_GAP_MS + FEED_RETRY_MS, asked: symbols.slice(), entries: prev ? prev.entries : {} };
  }
  const entries: Record<string, AnnualRows> = {};
  if (!whole && prev) Object.keys(prev.entries).forEach((k) => { entries[k] = prev.entries[k]!; });
  want.forEach((s, i) => { const a = got[i]; if (a) entries[s] = a; else delete entries[s]; });
  const asked = whole || !prev ? want.slice() : prev.asked.concat(want.filter((s) => prev.asked.indexOf(s) < 0));
  return { loadedAt: whole || !prev ? now : prev.loadedAt, asked, entries };
}

const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []);
const numbers = (x: unknown, n: number): Array<number | null> | null =>
  (Array.isArray(x) && x.length === n && x.every((v) => v === null || (typeof v === 'number' && Number.isFinite(v))) ? (x as Array<number | null>) : null);

/** one cached entry read back; null when it is not the shape of AnnualRows */
function rowsFromCache(x: unknown): AnnualRows | null {
  const d = x as Record<string, unknown> | null;
  if (!d || typeof d !== 'object' || !Array.isArray(d.end)) return null;
  const end = strings(d.end);
  if (end.length !== d.end.length) return null;
  const operatingIncome = numbers(d.operatingIncome, end.length), taxRate = numbers(d.taxRate, end.length);
  const revenue = numbers(d.revenue, end.length), netIncome = numbers(d.netIncome, end.length), fcf = numbers(d.fcf, end.length);
  const debt = numbers(d.debt, end.length), cash = numbers(d.cash, end.length), equity = numbers(d.equity, end.length);
  // the share counts come from another table of the file, so their length is their own
  const sharesDiluted = Array.isArray(d.sharesDiluted) ? numbers(d.sharesDiluted, d.sharesDiluted.length) : null;
  return revenue && netIncome && fcf && debt && cash && equity && operatingIncome && taxRate && sharesDiluted ? { end, revenue, netIncome, fcf, debt, cash, equity, operatingIncome, taxRate, sharesDiluted } : null;
}

/** 4 since the diluted share counts (owner 2026-12-20, True net buyback and Shareholder yield), 3 since the operating income and tax rate columns (High ROIC), 2 since the equity column: an older cache lacks them, so it is read again at once */
export const ANNUAL_CACHE_V = 4;
export const annualToJson = (s: AnnualState): string => JSON.stringify({ v: ANNUAL_CACHE_V, ...s });
export function annualFromJson(text: string | null): AnnualState | null {
  try {
    const d = JSON.parse(text ?? '') as Record<string, unknown> | null;
    if (!d || d.v !== ANNUAL_CACHE_V || typeof d.loadedAt !== 'number' || !Number.isFinite(d.loadedAt)) return null;
    const entries: Record<string, AnnualRows> = {};
    const raw = d.entries && typeof d.entries === 'object' && !Array.isArray(d.entries) ? (d.entries as Record<string, unknown>) : {};
    Object.keys(raw).forEach((k) => { const a = rowsFromCache(raw[k]); if (a) entries[k] = a; });
    return { loadedAt: d.loadedAt, asked: strings(d.asked), entries };
  } catch {
    return null;
  }
}

/** the live state, the shape the hook of the other feeds uses (ui/useFeed.ts): a store, filled from the cache once a page, then by reads when due */
export interface DailyFeed<S> { store: Store<S | null>; restore: () => Promise<void>; ensure: (symbols: string[], fetcher?: Fetcher, now?: number) => Promise<void> }
/** a feed of one file a held stock, read once a day: the annual numbers here, the yearly dividends in app/dps-feed.ts */
export function createDailyFeed<S extends { loadedAt: number; asked: string[]; entries: Record<string, unknown> }>(f: { key: string; what: string; load: (symbols: string[], fetcher: Fetcher, now: number, prev: S | null) => Promise<S>; toJson: (s: S) => string; fromJson: (text: string | null) => S | null }): DailyFeed<S> {
  const store = createStore<S | null>(null);
  let restoring: Promise<void> | null = null;
  const restore = (): Promise<void> => {
    if (!restoring) restoring = cacheGet(f.key).then((raw) => { const s = f.fromJson(raw); if (s && !store.get()) store.set(s); }, () => undefined);
    return restoring;
  };
  let loading: Promise<void> | null = null;
  const ensure = async (symbols: string[], fetcher: Fetcher = (i, init) => fetch(i, init), now: number = Date.now()): Promise<void> => {
    await restore();
    if (loading || !annualToRead(store.get(), symbols, now).length) return loading ?? undefined;
    const before = store.get();
    loading = f.load(symbols, fetcher, now, before).then((s) => {
      if (s === before) return;
      console.info(`accounts feeds: ${f.what} of ${Object.keys(s.entries).length} of ${symbols.length} held stocks`);
      store.set(s);
      void cacheSet(f.key, f.toJson(s));
    }).catch(() => undefined).finally(() => { loading = null; });
    return loading;
  };
  return { store, restore, ensure };
}
export const createAnnualFeed = (bases: () => string[] = compoundersBases): DailyFeed<AnnualState> =>
  createDailyFeed<AnnualState>({ key: ANNUAL_CACHE_KEY, what: 'annual numbers', load: (symbols, fetcher, now, prev) => loadAnnual(symbols, fetcher, now, prev, bases()), toJson: annualToJson, fromJson: annualFromJson });
export const ANNUAL = createAnnualFeed();

/** the positions with the annual numbers of their stock put on; the same array back when the state is empty */
export function withAnnual(ps: Position[], state: AnnualState | null): Position[] {
  if (!state) return ps;
  let changed = false;
  const out = ps.map((p) => {
    if (p.kind !== 'position') return p;
    const a = state.entries[p.symbol];
    if (a === p.annual || (!a && !p.annual)) return p;
    changed = true;
    const next: Position = { ...p, annual: a };
    if (!a) delete next.annual;
    return next;
  });
  return changed ? out : ps;
}
