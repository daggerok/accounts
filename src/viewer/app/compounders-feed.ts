/// <reference lib="esnext" />
// The compounder measures of the held symbols (plan compounder-tools A-C1) from the data repo compounders-scores: the clone
// next to the page first (`../compounders-scores/api/`, on Pages the same origin, on `bun run serve` the clone in this folder
// through .proxyrc.js), then https://daggerok.github.io/compounders-scores/api/; `?api=local` or `?api=remote` forces one.
// The rules of the other feeds: read only while a compounder column shows, is sorted by or filtered, or the columns window is
// open (ui/useFeed.ts), at most every 6 hours, the rows of the held symbols and the definitions kept in the viewer's IndexedDB
// database `accounts` under their own key; a dataset that does not answer reads as empty, quietly, and the table works as before
import { apiMode, dataBases, loadDataset, type Loaded } from 'scores-core/loader';
import type { Position } from '../../shared/model';
import { COMPOUNDERS_ITEM, LEVELS_PART, VALUES_PART, compoundersSourceOf, sourceFromJson, type CompoundersSource } from '../../shared/compounders';
import { rangeTickers } from '../../shared/price-ranges';
import { createStore, type Store } from '../../shared/store';
import { cacheGet, cacheSet } from './cache';
import { criteriaDue } from './criteria-feed';
import { FEED_GAP_MS, FEED_RETRY_MS, type Fetcher } from './feeds';

export const COMPOUNDERS_CACHE_KEY = 'compounders-scores';
const TIMEOUT_MS = 15000;

export interface CompoundersState { loadedAt: number; asked: string[]; source: CompoundersSource | null }

/** the page address the relative base is seen from; none outside a browser */
const here = (): string | undefined => (typeof location !== 'undefined' && /^https?:/.test(location.href) ? location.href : undefined);
/** the bases to try, in order: the switch `?api=` of the page address, else the clone next to the page, then Pages */
export const compoundersBases = (): string[] => dataBases(COMPOUNDERS_ITEM, apiMode(typeof location !== 'undefined' ? location.search : ''));

/**
 * Both parts of the held symbols' rows; a published index without the part `levels` yet (before the first run that writes it)
 * is asked again for `values` alone, so the value columns come without the level ones. Nothing answered: tried again in 10
 * minutes, not 6 hours, and the earlier source stays
 */
export async function loadCompounders(symbols: string[], fetcher: Fetcher, now: number, prev: CompoundersState | null, bases: string[] = compoundersBases()): Promise<CompoundersState> {
  const keys = Array.from(new Set(symbols.flatMap(rangeTickers)));
  const ask = (base: string, parts: string[]): Promise<Loaded | null> => loadDataset([base], COMPOUNDERS_ITEM, { parts, keys }, fetcher, TIMEOUT_MS, here());
  // base by base, so a clone next to the page that has only `values` still wins over the published site
  let loaded: Loaded | null = null;
  for (let i = 0; i < bases.length && !loaded; i += 1) loaded = (await ask(bases[i]!, [LEVELS_PART, VALUES_PART])) ?? (await ask(bases[i]!, [VALUES_PART]));
  const source = compoundersSourceOf(loaded, symbols);
  return { loadedAt: source ? now : now - FEED_GAP_MS + FEED_RETRY_MS, asked: symbols.slice(), source: source ?? prev?.source ?? null };
}

export const compoundersToJson = (s: CompoundersState): string => JSON.stringify({ v: 1, ...s });
export function compoundersFromJson(text: string | null): CompoundersState | null {
  try {
    const d = JSON.parse(text ?? '') as Record<string, unknown> | null;
    if (!d || d.v !== 1 || typeof d.loadedAt !== 'number' || !Number.isFinite(d.loadedAt)) return null;
    const asked = Array.isArray(d.asked) ? d.asked.filter((x): x is string => typeof x === 'string') : [];
    return { loadedAt: d.loadedAt, asked, source: sourceFromJson(d.source) };
  } catch {
    return null;
  }
}

/** the live state, the shape the hook of the other feeds uses (ui/useFeed.ts): a store, filled from the cache once a page, then by loads when due */
export interface CompoundersFeed { store: Store<CompoundersState | null>; restore: () => Promise<void>; ensure: (symbols: string[], fetcher?: Fetcher, now?: number) => Promise<void> }
export function createCompoundersFeed(load: typeof loadCompounders = loadCompounders): CompoundersFeed {
  const store = createStore<CompoundersState | null>(null);
  let restoring: Promise<void> | null = null;
  const restore = (): Promise<void> => {
    if (!restoring) restoring = cacheGet(COMPOUNDERS_CACHE_KEY).then((raw) => { const s = compoundersFromJson(raw); if (s && !store.get()) store.set(s); }, () => undefined);
    return restoring;
  };
  let loading: Promise<void> | null = null;
  const ensure = async (symbols: string[], fetcher: Fetcher = (i, init) => fetch(i, init), now: number = Date.now()): Promise<void> => {
    await restore();
    if (loading || !criteriaDue(store.get(), symbols, now)) return loading ?? undefined;
    loading = load(symbols, fetcher, now, store.get()).then((s) => {
      console.info(`accounts feeds: compounder measures of ${s.source ? Object.keys(s.source.entries).length : 0} symbols`);
      store.set(s);
      void cacheSet(COMPOUNDERS_CACHE_KEY, compoundersToJson(s));
    }).finally(() => { loading = null; });
    return loading;
  };
  return { store, restore, ensure };
}
export const COMPOUNDERS = createCompoundersFeed();

/** The positions with their compounder row put on; the same array back when the state is empty */
export function withCompounders(ps: Position[], state: CompoundersState | null): Position[] {
  const src = state?.source;
  if (!src) return ps;
  let changed = false;
  const out = ps.map((p) => {
    if (p.kind !== 'position') return p;
    const e = src.entries[p.symbol];
    if (!e && !p.compounder) return p;
    changed = true;
    const next: Position = { ...p, compounder: e ? { fields: e, asOf: src.asOf } : undefined };
    if (!e) delete next.compounder;
    return next;
  });
  return changed ? out : ps;
}
