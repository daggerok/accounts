/// <reference lib="esnext" />
// The buy criteria of the held symbols (plan buy-scorecards A1): `api/stocks/criteria.json` of the Stocks app and
// `api/criteria/etfs.json` of the ETFs hub, both on the origin https://daggerok.github.io (CSP connect-src 'self'). Not a
// FeedKind of app/feeds.ts: those read one file per brand with the hub index, while these are two whole-universe files with
// a shared shape. It keeps the rules of the feeds: read only while a criteria column shows, is sorted by or filtered (ui/useFeed.ts),
// at most every 6 hours (FEED_GAP_MS), the entries of the held symbols and the definitions kept in the viewer's IndexedDB
// database `accounts` under their own key, a missing file (not published yet: 404) or a broken one reads as empty, quietly
import type { Position } from '../../shared/model';
import { parseCriteria, entryOf, flagsText, stopsText, type BuyEntry, type CriteriaDef, type CriteriaEntry, type CriteriaStop, type Locale, criteriaSymbols } from '../../shared/criteria';
import { enumsOf, etfBadgesOf, etfSymbols, parseEtfProfile, type EtfBadges, type EtfEnums } from '../../shared/etf-profile';
import { rangeTickers } from '../../shared/price-ranges';
import { createStore, type Store } from '../../shared/store';
import { cacheGet, cacheSet } from './cache';
import { ETFS_URL, STOCKS_URL } from './fundamentals';
import { FEED_GAP_MS, FEED_RETRY_MS, getJson, type Fetcher } from './feeds';

export const STOCKS_CRITERIA_URL = `${STOCKS_URL}api/stocks/criteria.json`;
export const ETFS_CRITERIA_URL = `${ETFS_URL}api/criteria/etfs.json`;
/** the ETF strategy badges of the labelled funds, published by the hub beside etfs.json */
export const ETFS_PROFILE_URL = `${ETFS_URL}api/criteria/etf-profile.json`;
export const CRITERIA_CACHE_KEY = 'buy-criteria';
/** the fund whose dividend yield the rule Dividend yield vs SPY compares with: read from the ETFs file whether held or not */
export const BENCHMARK_SYMBOL = 'SPY';
/** 4 since the ETF strategy badges (2026-12-27); 3 since the shareholderYield column (2026-12-21: a cache read before it had no such field, so the Shareholder yield pill saw no data for any held stock); 2 since the SPY entry (owner 2026-12-20). An older cache is dropped and both files are read again at once */
export const CRITERIA_CACHE_V = 4;

/** one file: its definitions and the entries of the held symbols */
export interface CriteriaSource { criteriaVersion: number; generatedAt: string; asOf: { feed: string; price: string | null }; defs: CriteriaDef[]; stops: CriteriaStop[]; entries: Record<string, CriteriaEntry> }
export interface EtfProfileSource { generatedAt: string; enums: EtfEnums; entries: Record<string, EtfBadges> }
export interface CriteriaState { loadedAt: number; asked: string[]; failed: string[]; stocks: CriteriaSource | null; etfs: CriteriaSource | null; profile?: EtfProfileSource | null }

/** the entries of `symbols` (under any spelling a feed may know them by) out of a parsed file */
export function sourceOf(json: unknown, symbols: readonly string[]): CriteriaSource | null {
  const file = parseCriteria(json);
  if (!file) return null;
  const have = new Set(criteriaSymbols(file));
  const entries: Record<string, CriteriaEntry> = {};
  symbols.forEach((s) => {
    const name = rangeTickers(s).find((n) => have.has(n));
    const e = name ? entryOf(file, name) : null;
    if (e) entries[s] = e;
  });
  return { criteriaVersion: file.criteriaVersion, generatedAt: file.generatedAt, asOf: file.asOf, defs: file.defs, stops: file.stops, entries };
}

/** the badges of `symbols` out of the hub's file, under any spelling a feed may know them by */
export function profileOf(json: unknown, symbols: readonly string[]): EtfProfileSource | null {
  const file = parseEtfProfile(json);
  if (!file) return null;
  const have = new Set(etfSymbols(file));
  const entries: Record<string, EtfBadges> = {};
  symbols.forEach((s) => {
    const name = rangeTickers(s).find((n) => have.has(n));
    const badges = name ? etfBadgesOf(file, name) : null;
    if (badges) entries[s] = badges;
  });
  return { generatedAt: file.generatedAt, enums: file.enums, entries };
}

/** Reads the files at once; a file that fails keeps the earlier source of its kind. Nothing answered: tried again in 10 minutes, not 6 hours */
export async function loadCriteria(symbols: string[], fetcher: Fetcher, now: number, prev: CriteriaState | null): Promise<CriteriaState> {
  const [s, e, b] = await Promise.all([getJson(STOCKS_CRITERIA_URL, fetcher), getJson(ETFS_CRITERIA_URL, fetcher), getJson(ETFS_PROFILE_URL, fetcher)]);
  const stocks = s === undefined ? null : sourceOf(s, symbols);
  const etfs = e === undefined ? null : sourceOf(e, symbols.indexOf(BENCHMARK_SYMBOL) < 0 ? symbols.concat(BENCHMARK_SYMBOL) : symbols);
  const profile = b === undefined ? null : profileOf(b, symbols);
  const failed = [stocks ? '' : STOCKS_CRITERIA_URL, etfs ? '' : ETFS_CRITERIA_URL, profile ? '' : ETFS_PROFILE_URL].filter(Boolean);
  const keep = (next: CriteriaSource | null, before: CriteriaSource | null | undefined): CriteriaSource | null => next ?? before ?? null;
  const loadedAt = stocks || etfs ? now : now - FEED_GAP_MS + FEED_RETRY_MS;
  return { loadedAt, asked: symbols.slice(), failed, stocks: keep(stocks, prev?.stocks), etfs: keep(etfs, prev?.etfs), profile: profile ?? prev?.profile ?? null };
}

/** a load is due: never loaded, 6 hours old, or 10 minutes old while a held symbol was not looked for yet */
export function criteriaDue(state: Pick<CriteriaState, 'loadedAt' | 'asked'> | null, symbols: string[], now: number): boolean {
  if (!state) return true;
  const age = now - state.loadedAt;
  if (age >= FEED_GAP_MS || age < 0) return true;
  return age >= FEED_RETRY_MS && symbols.some((s) => state.asked.indexOf(s) < 0);
}

const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []);
const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** a cached source, read back through the same checks as a file's definitions; null when it is not one */
function sourceFromCache(x: unknown): CriteriaSource | null {
  if (!isObject(x) || !Array.isArray(x.defs) || !Array.isArray(x.stops) || !isObject(x.entries) || typeof x.generatedAt !== 'string' || typeof x.criteriaVersion !== 'number') return null;
  const rebuilt = parseCriteria({ schemaVersion: 1, criteriaVersion: x.criteriaVersion, generatedAt: x.generatedAt, asOf: x.asOf, defs: x.defs, stops: x.stops, fields: ['ticker'], rows: [] });
  if (!rebuilt) return null;
  const entries: Record<string, CriteriaEntry> = {};
  Object.keys(x.entries).forEach((k) => { const v = (x.entries as Record<string, unknown>)[k]; if (isObject(v)) entries[k] = v; });
  return { criteriaVersion: rebuilt.criteriaVersion, generatedAt: rebuilt.generatedAt, asOf: rebuilt.asOf, defs: rebuilt.defs, stops: rebuilt.stops, entries };
}
/** a cached badge source; null when it is not one */
function profileFromCache(x: unknown): EtfProfileSource | null {
  if (!isObject(x) || typeof x.generatedAt !== 'string' || !isObject(x.entries)) return null;
  const enums = enumsOf(x.enums);
  return enums ? { generatedAt: x.generatedAt, enums, entries: x.entries as Record<string, EtfBadges> } : null;
}
export const criteriaToJson = (s: CriteriaState): string => JSON.stringify({ v: CRITERIA_CACHE_V, ...s });
export function criteriaFromJson(text: string | null): CriteriaState | null {
  try {
    const d = JSON.parse(text ?? '') as Record<string, unknown> | null;
    if (!d || d.v !== CRITERIA_CACHE_V || typeof d.loadedAt !== 'number' || !Number.isFinite(d.loadedAt)) return null;
    return { loadedAt: d.loadedAt, asked: strings(d.asked), failed: strings(d.failed), stocks: sourceFromCache(d.stocks), etfs: sourceFromCache(d.etfs), profile: profileFromCache(d.profile) };
  } catch {
    return null;
  }
}

/** the live state, same shape the hook of the other feeds uses (ui/useFeed.ts): a store, filled from the cache once a page, then by loads when due */
export interface CriteriaFeed { store: Store<CriteriaState | null>; restore: () => Promise<void>; ensure: (symbols: string[], fetcher?: Fetcher, now?: number) => Promise<void> }
export function createCriteriaFeed(): CriteriaFeed {
  const store = createStore<CriteriaState | null>(null);
  let restoring: Promise<void> | null = null;
  const restore = (): Promise<void> => {
    if (!restoring) restoring = cacheGet(CRITERIA_CACHE_KEY).then((raw) => { const s = criteriaFromJson(raw); if (s && !store.get()) store.set(s); }, () => undefined);
    return restoring;
  };
  let loading: Promise<void> | null = null;
  const ensure = async (symbols: string[], fetcher: Fetcher = (i, init) => fetch(i, init), now: number = Date.now()): Promise<void> => {
    await restore();
    if (loading || !criteriaDue(store.get(), symbols, now)) return loading ?? undefined;
    loading = loadCriteria(symbols, fetcher, now, store.get()).then((s) => {
      console.info(`accounts feeds: buy criteria from ${3 - s.failed.length} of 3 files`);
      store.set(s);
      void cacheSet(CRITERIA_CACHE_KEY, criteriaToJson(s));
    }).finally(() => { loading = null; });
    return loading;
  };
  return { store, restore, ensure };
}
export const CRITERIA = createCriteriaFeed();

/**
 * The positions with their criteria entry put on: the Stocks file first, then the ETFs file; the texts of the stops and red
 * flags made for `locale`. The same array back when the state is empty
 */
export function withBuy(ps: Position[], state: CriteriaState | null, locale: Locale): Position[] {
  if (!state || (!state.stocks && !state.etfs && !state.profile)) return ps;
  const spyRaw = state.etfs?.entries[BENCHMARK_SYMBOL]?.dividendYield;
  const spyYield = typeof spyRaw === 'number' && Number.isFinite(spyRaw) && spyRaw > 0 ? spyRaw : undefined;
  let changed = false;
  const out = ps.map((p) => {
    if (p.kind !== 'position') return p;
    const src: Array<['stocks' | 'etfs', CriteriaSource | null]> = [['stocks', state.stocks], ['etfs', state.etfs]];
    let buy: BuyEntry | undefined;
    for (const [source, s] of src) {
      const e = s?.entries[p.symbol];
      if (s && e) { buy = { source, fields: e, flags: flagsText(e, s.defs, locale), stops: stopsText(e, s.stops, locale), tags: Array.isArray(e.tags) ? e.tags.filter((x) => typeof x === 'string').join('; ') : '', asOf: s.asOf.price ?? s.asOf.feed, defs: s.defs, stopDefs: s.stops, ...(spyYield === undefined ? {} : { spyYield }) }; break; }
    }
    const etf = state.profile?.entries[p.symbol];
    if (!buy && !p.buy && !etf && !p.etf) return p;
    changed = true;
    const next: Position = { ...p, buy };
    if (!buy) delete next.buy;
    if (etf) next.etf = etf;
    else delete next.etf;
    return next;
  });
  return changed ? out : ps;
}
