/// <reference lib="esnext" />
// The compounder measures of the held symbols (plan compounder-tools A-C1) from the data repo compounders-scores: the clone
// next to the page first (`../compounders-scores/api/`, on Pages the same origin, on `bun run serve` the clone in this folder
// through .proxyrc.js), then https://daggerok.github.io/compounders-scores/api/; `?api=local` or `?api=remote` forces one.
// Read only while a compounder column shows, is sorted by or filtered, or the columns window is open (ui/useFeed.ts). The
// copy in the viewer's IndexedDB database `accounts` (own key) carries the version of the data it was read from; the small
// `index.json` is asked at once on every page open, then every 5 minutes and on the return to the tab, and the parts are read
// only when the published version is not the one of the copy (owner 2026-12-12: the copy stayed old for 6 hours after a fix
// was published). An index that does not answer leaves the copy as it is, quietly; ↻ in the columns window reads at once
import { apiMode, dataBases, fnv1a32, loadDataset, resolveUrl, type DatasetIndex, type Loaded } from 'scores-core/loader';
import type { Position } from '../../shared/model';
import { COMPOUNDERS_ITEM, LEVELS_PART, VALUES_PART, compoundersSourceOf, sourceFromJson, type CompoundersSource } from '../../shared/compounders';
import { rangeTickers } from '../../shared/price-ranges';
import { createStore, type Store } from '../../shared/store';
import { cacheGet, cacheSet } from './cache';
import type { Fetcher } from './feeds';

export const COMPOUNDERS_CACHE_KEY = 'compounders-scores';
const TIMEOUT_MS = 15000;
/** how often an open tab asks the index again */
export const COMPOUNDERS_CHECK_MS = 5 * 60 * 1000;
/** two asks closer than this (a quick switch away and back, the columns window opened twice) are one; the first ask of a page always goes */
export const COMPOUNDERS_QUIET_MS = 30 * 1000;

/** the version of the published data: the run time of its index, and a print of the whole index (the parts' rows, bytes, files and `meta`) */
export interface CompoundersVersion { generatedAt: string; print: string }
export interface CompoundersState { loadedAt: number; asked: string[]; source: CompoundersSource | null; version: CompoundersVersion | null }

/** the page address the relative base is seen from; none outside a browser */
const here = (): string | undefined => (typeof location !== 'undefined' && /^https?:/.test(location.href) ? location.href : undefined);
/** the bases to try, in order: the switch `?api=` of the page address, else the clone next to the page, then Pages */
export const compoundersBases = (): string[] => dataBases(COMPOUNDERS_ITEM, apiMode(typeof location !== 'undefined' ? location.search : ''));
/** every file of this feed is asked past the browser's HTTP cache (Pages answers with max-age=600): the server says 304 when it is the same */
const fresh = (fetcher: Fetcher): Fetcher => (url, init) => fetcher(url, { ...init, cache: 'no-cache' });

export const versionOf = (index: DatasetIndex): CompoundersVersion => ({ generatedAt: index.generatedAt, print: fnv1a32(JSON.stringify(index)).toString(16) });

/**
 * The version of what `loaded` holds: that of its index, unless a part file is older than its index (Pages may serve a new
 * index before the files it names): then the oldest part's time and no print, so the next check reads the parts again
 */
export function loadedVersion(loaded: Loaded): CompoundersVersion {
  const times = Object.keys(loaded.parts).map((k) => loaded.parts[k]!.generatedAt);
  const oldest = times.reduce((a, b) => (b < a ? b : a), loaded.index.generatedAt);
  return oldest < loaded.index.generatedAt ? { generatedAt: oldest, print: '' } : versionOf(loaded.index);
}

/** The version published now: the index of the first base that answers (a forward `moved` followed at most twice); null when none does */
export async function publishedVersion(fetcher: Fetcher, bases: string[] = compoundersBases()): Promise<CompoundersVersion | null> {
  const ask = fresh(fetcher);
  for (let i = 0; i < bases.length; i += 1) {
    let url = resolveUrl('index.json', bases[i]!, here());
    for (let hop = 0; hop < 3; hop += 1) {
      let d: Record<string, unknown> | null = null;
      try {
        const res = await ask(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        d = res.ok ? (await res.json()) as Record<string, unknown> : null;
      } catch { d = null; }
      if (!d || typeof d !== 'object' || d.schemaVersion !== 1 || d.dataset !== COMPOUNDERS_ITEM) break;
      if (typeof d.moved === 'string' && d.moved) { url = resolveUrl(d.moved, url, here()); continue; }
      if (typeof d.generatedAt !== 'string' || !Array.isArray(d.parts)) break;
      return versionOf(d as unknown as DatasetIndex);
    }
  }
  return null;
}

/**
 * Read the parts? A copy without a version (cached before versions were kept), with no source or without a held symbol is
 * read; else only a published version other than the copy's and not older than it (a copy is never swapped for an older
 * one). An index that did not answer reads nothing: the copy stays
 */
export function needsLoad(state: CompoundersState | null, published: CompoundersVersion | null, symbols: readonly string[]): boolean {
  if (!published) return false;
  if (!state || !state.source || !state.version) return true;
  if (symbols.some((s) => state.asked.indexOf(s) < 0)) return true;
  if (published.print === state.version.print) return false;
  return published.generatedAt >= state.version.generatedAt;
}

/**
 * Both parts of the held symbols' rows; a published index without the part `levels` yet (before the first run that writes it)
 * is asked again for `values` alone, so the value columns come without the level ones. Nothing answered: the earlier source
 * and its version stay
 */
export async function loadCompounders(symbols: string[], fetcher: Fetcher, now: number, prev: CompoundersState | null, bases: string[] = compoundersBases()): Promise<CompoundersState> {
  const keys = Array.from(new Set(symbols.flatMap(rangeTickers)));
  const ask = (base: string, parts: string[]): Promise<Loaded | null> => loadDataset([base], COMPOUNDERS_ITEM, { parts, keys }, fresh(fetcher), TIMEOUT_MS, here());
  // base by base, so a clone next to the page that has only `values` still wins over the published site
  let loaded: Loaded | null = null;
  for (let i = 0; i < bases.length && !loaded; i += 1) loaded = (await ask(bases[i]!, [LEVELS_PART, VALUES_PART])) ?? (await ask(bases[i]!, [VALUES_PART]));
  const source = compoundersSourceOf(loaded, symbols);
  if (!source || !loaded) return { loadedAt: prev?.loadedAt ?? 0, asked: prev?.asked ?? [], source: prev?.source ?? null, version: prev?.version ?? null };
  return { loadedAt: now, asked: symbols.slice(), source, version: loadedVersion(loaded) };
}

export const compoundersToJson = (s: CompoundersState): string => JSON.stringify({ v: 1, ...s });
const versionFromJson = (x: unknown): CompoundersVersion | null => {
  const v = x as Partial<CompoundersVersion> | null;
  return v && typeof v === 'object' && typeof v.generatedAt === 'string' && typeof v.print === 'string' ? { generatedAt: v.generatedAt, print: v.print } : null;
};
/** a cached copy; one written before versions were kept reads with `version: null`, so the next check reads the parts once */
export function compoundersFromJson(text: string | null): CompoundersState | null {
  try {
    const d = JSON.parse(text ?? '') as Record<string, unknown> | null;
    if (!d || d.v !== 1 || typeof d.loadedAt !== 'number' || !Number.isFinite(d.loadedAt)) return null;
    const asked = Array.isArray(d.asked) ? d.asked.filter((x): x is string => typeof x === 'string') : [];
    return { loadedAt: d.loadedAt, asked, source: sourceFromJson(d.source), version: versionFromJson(d.version) };
  } catch {
    return null;
  }
}

/** what a forced read (↻) ended with: the published data is the same as the copy, newer than it, or could not be reached */
export type ReadKind = 'same' | 'newer' | 'failed';
/** The result of a forced read: `reached` false when no source answered (the copy stays); the same print means the same data */
export function readKind(before: CompoundersVersion | null, after: CompoundersVersion | null, reached: boolean): ReadKind {
  if (!reached) return 'failed';
  return before && after && before.print === after.print && before.generatedAt === after.generatedAt ? 'same' : 'newer';
}
export interface ReadResult { kind: ReadKind; generatedAt: string | null }

export interface CompoundersDeps { load: typeof loadCompounders; published: (fetcher: Fetcher) => Promise<CompoundersVersion | null> }
/**
 * The live state, the shape the hook of the other feeds uses (ui/useFeed.ts): a store, filled from the cache once a page,
 * then checked against the published version. `ensure` asks the index (the first time of a page always, later not within
 * COMPOUNDERS_QUIET_MS of the last ask) and reads the parts when needsLoad says so; `force` (↻) reads them without asking.
 * One check or read at a time: a call while one runs waits for it. `busy` is true while one runs
 */
export interface CompoundersFeed {
  store: Store<CompoundersState | null>; busy: Store<boolean>; result: Store<ReadResult | null>; restore: () => Promise<void>;
  ensure: (symbols: string[], fetcher?: Fetcher, now?: number, force?: boolean) => Promise<void>;
}
export function createCompoundersFeed(deps: CompoundersDeps = { load: loadCompounders, published: (f) => publishedVersion(f) }): CompoundersFeed {
  const store = createStore<CompoundersState | null>(null);
  const busy = createStore(false);
  const result = createStore<ReadResult | null>(null);
  let restoring: Promise<void> | null = null;
  const restore = (): Promise<void> => {
    if (!restoring) restoring = cacheGet(COMPOUNDERS_CACHE_KEY).then((raw) => { const s = compoundersFromJson(raw); if (s && !store.get()) store.set(s); }, () => undefined);
    return restoring;
  };
  let loading: Promise<void> | null = null;
  let askedAt: number | null = null;
  const ensure = async (symbols: string[], fetcher: Fetcher = (i, init) => fetch(i, init), now: number = Date.now(), force = false): Promise<void> => {
    await restore();
    if (loading) return loading;
    const newSymbol = symbols.some((s) => (store.get()?.asked ?? []).indexOf(s) < 0);
    if (!force && !newSymbol && askedAt !== null && now >= askedAt && now - askedAt < COMPOUNDERS_QUIET_MS) return undefined;
    askedAt = now;
    busy.set(true);
    if (force) result.set(null);
    loading = (async () => {
      if (!force && !needsLoad(store.get(), await deps.published(fetcher), symbols)) return;
      const before = store.get();
      const s = await deps.load(symbols, fetcher, now, before);
      const reached = !(s.source === before?.source && s.version === before?.version);
      if (force) result.set({ kind: readKind(before?.version ?? null, s.version, reached), generatedAt: s.version?.generatedAt ?? before?.version?.generatedAt ?? null });
      if (!reached) return;
      console.info(`accounts feeds: compounder measures of ${s.source ? Object.keys(s.source.entries).length : 0} symbols, data of ${s.version?.generatedAt ?? '-'}`);
      store.set(s);
      void cacheSet(COMPOUNDERS_CACHE_KEY, compoundersToJson(s));
    })().catch(() => { if (force) result.set({ kind: 'failed', generatedAt: store.get()?.version?.generatedAt ?? null }); }).finally(() => { loading = null; busy.set(false); });
    return loading;
  };
  return { store, busy, result, restore, ensure };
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
    const next: Position = { ...p, compounder: e ? { fields: e, asOf: src.asOf, levelIds: src.defs.map((d) => d.id) } : undefined };
    if (!e) delete next.compounder;
    return next;
  });
  return changed ? out : ps;
}
