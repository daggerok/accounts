/// <reference lib="esnext" />
// The published holdings of the held funds for the Look-through page (plan etf-look-through, owner 2026-12-22): the hub index
// says which brand has a fund, the brand's app publishes `funds/<TICKER>/meta.json` and its `holdings/001.json` pages, all on
// the origin https://daggerok.github.io (CSP connect-src 'self'). The hub's steps: a fund is read completely or not at all.
// Read only while the page is open (ui/useFeed.ts), at most every 6 hours, 4 funds at a time; kept in the viewer's IndexedDB
// database `accounts` under its own key. The sectors come from the Stocks app, by ticker
import type { Position } from '../../shared/model';
import { criteriaSymbols, entryOf, parseCriteria } from '../../shared/criteria';
import { rangeTickers } from '../../shared/price-ranges';
import { createStore, type Store } from '../../shared/store';
import { cacheGet, cacheSet } from './cache';
import { ETFS_CRITERIA_URL, STOCKS_CRITERIA_URL, criteriaDue } from './criteria-feed';
import { BRANDS_URL, FEED_GAP_MS, FEED_RETRY_MS, INDEX_URL, getJson, parseBrands, parseFeedIndex, type Fetcher } from './feeds';
import { hasNoWeights, holdingRow, lookPositions, parseHoldingsMeta, parseHoldingsPage, type FundStatus, type HoldingClass, type HoldingRow, type LookFund } from './look-through';

export const LOOK_CACHE_KEY = 'look-through';
export const LOOK_CACHE_V = 1;
const FUNDS_AT_ONCE = 4;
export interface FundState extends LookFund { repo: string | null; loadedAt: number }
export interface LookState { loadedAt: number; asked: string[]; funds: Record<string, FundState>; sectors: Record<string, string>; fundTickers: string[] }
/** where a fund's files are: its brand's repo and feed, and the name the brand has it under */
interface Place { name: string; repo: string; slug: string }

export const fundBase = (repo: string, slug: string, name: string): string => `https://daggerok.github.io/${repo}/api/${slug}/funds/${name}/`;

/** the held funds of every account, so another choice of the shown accounts asks nothing new */
export const heldFunds = (ps: readonly Position[]): string[] => Array.from(new Set(lookPositions(ps).filter((p) => p.kind === 'fund').map((p) => p.symbol))).sort();

function sectorsOf(json: unknown): Record<string, string> | null {
  const file = parseCriteria(json);
  if (!file) return null;
  const out: Record<string, string> = {};
  criteriaSymbols(file).forEach((s) => { const sector = entryOf(file, s)?.sector; if (typeof sector === 'string' && sector) out[s] = sector; });
  return out;
}

/** where each symbol is published and which tickers are funds: by the hub index, without a fresh one by the hub's list of funds; null when neither answers */
async function findPlaces(symbols: string[], index: ReturnType<typeof parseFeedIndex>, fetcher: Fetcher): Promise<{ places: Record<string, Place[]>; fundTickers: string[] } | null> {
  const places: Record<string, Place[]> = {};
  if (index) {
    const slugs = new Map(index.brands.map((b) => [b.repo, b.slug] as const));
    symbols.forEach((s) => { places[s] = rangeTickers(s).reduce<Place[]>((all, name) => all.concat((Object.prototype.hasOwnProperty.call(index.sources, name) ? index.sources[name]! : []).map((repo) => ({ name, repo, slug: slugs.get(repo)! }))), []); });
    return { places, fundTickers: Object.keys(index.sources) };
  }
  const [etfs, list] = await Promise.all([getJson(ETFS_CRITERIA_URL, fetcher), getJson(BRANDS_URL, fetcher)]);
  const file = parseCriteria(etfs);
  const brands = parseBrands(list);
  if (!file || !brands.length) return null;
  const have = new Set(criteriaSymbols(file));
  symbols.forEach((s) => {
    const name = rangeTickers(s).find((n) => have.has(n));
    const brand = name ? brands.find((b) => b.repo === entryOf(file, name)?.brand) : undefined;
    places[s] = name && brand ? [{ name, repo: brand.repo, slug: brand.slug }] : [];
  });
  return { places, fundTickers: Array.from(have) };
}

/** one fund: the first brand that publishes pages of it, every page, counted against the total the first page gives */
async function loadFund(symbol: string, places: Place[], fetcher: Fetcher, now: number): Promise<FundState> {
  const is = (status: FundStatus, repo: string | null = null, asOf = '', rows: HoldingRow[] = []): FundState => ({ symbol, status, asOf, rows, repo, loadedAt: now });
  if (!places.length) return is('no-brand');
  let answered = false;
  for (const p of places) {
    const base = fundBase(p.repo, p.slug, p.name);
    const json = await getJson(`${base}meta.json`, fetcher);
    if (json !== undefined) answered = true;
    const meta = parseHoldingsMeta(json);
    if (!meta) continue;
    const pages = await Promise.all(meta.pages.map((file) => getJson(`${base}holdings/${file}`, fetcher)));
    if (pages.some(hasNoWeights)) return is('no-holdings', p.repo, meta.asOf);
    const parsed = pages.map(parseHoldingsPage);
    if (parsed.some((x) => !x)) return is('failed', p.repo, meta.asOf);
    const rows = parsed.reduce<HoldingRow[]>((all, x) => all.concat(x!.rows), []);
    const want = parsed[0]!.totalRows;
    if (want !== null && want !== rows.length) return is('failed', p.repo, meta.asOf);
    return rows.length ? is('ok', p.repo, meta.asOf, rows) : is('no-holdings', p.repo, meta.asOf);
  }
  return is(answered ? 'no-holdings' : 'failed', places[0]!.repo); // no answer at all says nothing about what is published
}

/**
 * Reads the holdings of `symbols`. A fund read less than 6 hours ago is not asked again; one that cannot be read now keeps
 * its earlier complete holdings. When something could not be read the load counts as an old one: tried again in 10 minutes
 */
export async function loadLook(symbols: string[], fetcher: Fetcher, now: number, prev: LookState | null): Promise<LookState> {
  const [indexJson, stocksJson] = await Promise.all([getJson(INDEX_URL, fetcher), getJson(STOCKS_CRITERIA_URL, fetcher)]);
  const sectors = (stocksJson === undefined ? null : sectorsOf(stocksJson)) ?? prev?.sectors ?? {};
  const again = now - FEED_GAP_MS + FEED_RETRY_MS;
  const found = await findPlaces(symbols, parseFeedIndex(indexJson, now), fetcher);
  if (!found) {
    // nobody says where the funds are: what was read earlier stays, the rest was not read (not: is in no brand)
    const unread = symbols.reduce<Record<string, FundState>>((all, s) => { all[s] = { symbol: s, status: 'failed', asOf: '', rows: [], repo: null, loadedAt: now }; return all; }, {});
    return { loadedAt: again, asked: symbols.slice(), funds: { ...unread, ...prev?.funds }, sectors, fundTickers: prev?.fundTickers ?? [] };
  }
  const funds: Record<string, FundState> = {};
  let loadedAt = now;
  const queue = symbols.slice();
  const work = async (): Promise<void> => {
    for (let s = queue.shift(); s !== undefined; s = queue.shift()) {
      const before = prev?.funds[s]?.status === 'ok' ? prev.funds[s]! : null;
      if (before && now >= before.loadedAt && now - before.loadedAt < FEED_GAP_MS) { funds[s] = before; loadedAt = Math.min(loadedAt, before.loadedAt); continue; }
      const next = await loadFund(s, found.places[s] ?? [], fetcher, now);
      const unread = next.status === 'failed' || next.status === 'no-holdings';
      if (next.status === 'failed' || (unread && before)) loadedAt = Math.min(loadedAt, again);
      funds[s] = unread && before ? before : next;
    }
  };
  await Promise.all(Array.from({ length: Math.min(FUNDS_AT_ONCE, symbols.length) }, work));
  return { loadedAt, asked: symbols.slice(), funds, sectors, fundTickers: found.fundTickers };
}

/** the cache keeps of a row its cells, weight and class; the rest is built from them again */
export const lookToJson = (s: LookState): string => JSON.stringify({ v: LOOK_CACHE_V, ...s, funds: Object.values(s.funds).map((f) => ({ ...f, rows: f.rows.map((r) => [r.cells, r.weight, r.cls]) })) });
export function lookFromJson(text: string | null): LookState | null {
  try {
    const d = JSON.parse(text ?? '') as (Omit<LookState, 'funds'> & { v: number; funds: Array<Omit<FundState, 'rows'> & { rows: Array<[Record<string, unknown>, number | null, HoldingClass]> }> }) | null;
    if (!d || d.v !== LOOK_CACHE_V || typeof d.loadedAt !== 'number' || !Number.isFinite(d.loadedAt) || !Array.isArray(d.asked) || !Array.isArray(d.fundTickers) || !d.sectors) return null;
    const funds: Record<string, FundState> = {};
    d.funds.forEach((f) => { funds[f.symbol] = { ...f, rows: f.rows.map(([cells, weight, cls]) => holdingRow(cells, weight, cls)) }; });
    return { loadedAt: d.loadedAt, asked: d.asked, funds, sectors: d.sectors, fundTickers: d.fundTickers };
  } catch {
    return null;
  }
}

export interface LookFeed { store: Store<LookState | null>; restore: () => Promise<void>; ensure: (symbols: string[], fetcher?: Fetcher, now?: number) => Promise<void> }
export function createLookFeed(): LookFeed {
  const store = createStore<LookState | null>(null);
  let restoring: Promise<void> | null = null;
  const restore = (): Promise<void> => {
    if (!restoring) restoring = cacheGet(LOOK_CACHE_KEY).then((raw) => { const s = lookFromJson(raw); if (s && !store.get()) store.set(s); }, () => undefined);
    return restoring;
  };
  let loading: Promise<void> | null = null;
  const ensure = async (symbols: string[], fetcher: Fetcher = (i, init) => fetch(i, init), now: number = Date.now()): Promise<void> => {
    await restore();
    if (loading || !criteriaDue(store.get(), symbols, now)) return loading ?? undefined;
    loading = loadLook(symbols, fetcher, now, store.get()).then((s) => {
      console.info(`accounts feeds: look-through ${symbols.filter((x) => s.funds[x]?.status === 'ok').length} of ${symbols.length} funds expanded`);
      store.set(s);
      void cacheSet(LOOK_CACHE_KEY, lookToJson(s));
    }).finally(() => { loading = null; });
    return loading;
  };
  return { store, restore, ensure };
}
export const LOOK = createLookFeed();
