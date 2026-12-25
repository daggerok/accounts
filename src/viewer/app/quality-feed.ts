/// <reference lib="esnext" />
// The universe of the quality screener (owner 2026-12-25): criteria.json of the Stocks app and the part `quality` of the data
// repo compounders-scores, read and kept as the rating universe is (app/rating-feed.ts createUniverseFeed), under its own key.
// Only the fields shared/quality.ts reads are kept, as published; the facts are worked out on reading. A part that does not
// answer leaves its fields of before, with nothing before they are no data
import { joinParts, loadDataset } from 'scores-core/loader';
import { COMPOUNDERS_ITEM } from '../../shared/compounders';
import { criteriaSymbols, entryOf, parseCriteria } from '../../shared/criteria';
import type { Position } from '../../shared/model';
import { rangeTickers } from '../../shared/price-ranges';
import { QUALITY_CRITERIA, QUALITY_CRITERIA_FIELDS, QUALITY_PART_FIELDS, qualityFacts, type QualityFacts, type QualityField, type QualityRaw } from '../../shared/quality';
import { kindOf } from '../../shared/security-kind';
import { compoundersBases } from './compounders-feed';
import { STOCKS_CRITERIA_URL } from './criteria-feed';
import { FEED_GAP_MS, FEED_RETRY_MS, getJson, type Fetcher } from './feeds';
import { createUniverseFeed, here } from './rating-feed';

export const QUALITY_CACHE_KEY = 'quality-screener';
export const QUALITY_CACHE_V = 1;
export interface QualityState { loadedAt: number; rows: Record<string, QualityRaw> }

const plain = (v: unknown): number | string | boolean | null => (typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) ? v : null);

/** the published values of one symbol, only the ones there are */
function put(raw: QualityRaw, fields: readonly QualityField[], of: (f: string) => unknown): void {
  fields.forEach((f) => { const v = plain(of(f)); if (v !== null) raw[f] = v; });
}

/** criteria.json gives the companies, the joined part adds its fields; null when the first file is not one */
export function qualityRows(criteriaJson: unknown, part: { fields: string[]; rows: unknown[][] } | null, prev: QualityState | null = null): Record<string, QualityRaw> | null {
  const file = parseCriteria(criteriaJson);
  if (!file) return null;
  const at = part ? part.fields.indexOf('ticker') : -1;
  const extra = new Map<string, unknown[]>();
  if (part && at >= 0) part.rows.forEach((r) => { if (typeof r[at] === 'string') extra.set(r[at] as string, r); });
  const out: Record<string, QualityRaw> = {};
  criteriaSymbols(file).forEach((symbol) => {
    const entry = entryOf(file, symbol)!;
    const raw: QualityRaw = {};
    put(raw, QUALITY_CRITERIA_FIELDS, (f) => entry[f]);
    const row = extra.get(symbol), old = prev?.rows[symbol];
    if (part && row) put(raw, QUALITY_PART_FIELDS, (f) => row[part.fields.indexOf(f)]);
    else if (!part && old) put(raw, QUALITY_PART_FIELDS, (f) => old[f as QualityField]);
    out[symbol] = raw;
  });
  return Object.keys(out).length ? out : null;
}

/** both files at once; without the first the state of before stays, without the part its fields of before; what did not answer is asked again in 10 minutes */
export async function loadQuality(fetcher: Fetcher, now: number, prev: QualityState | null, bases: string[] = compoundersBases()): Promise<QualityState | null> {
  const [json, loaded] = await Promise.all([
    getJson(STOCKS_CRITERIA_URL, fetcher),
    loadDataset(bases, COMPOUNDERS_ITEM, { fields: QUALITY_PART_FIELDS.slice() }, (u, init) => fetcher(u, { ...init, cache: 'no-cache' }), 30000, here()).catch(() => null),
  ]);
  const joined = loaded ? joinParts(loaded) : null;
  // an index of before the part was published answers with none of its fields: the same as no answer
  const part = joined && joined.fields.indexOf('fcfNegativeYears5y') >= 0 ? joined : null;
  const rows = json === undefined ? null : qualityRows(json, part, prev);
  const soon = now - FEED_GAP_MS + FEED_RETRY_MS;
  if (!rows) return prev ? { loadedAt: soon, rows: prev.rows } : null;
  return { loadedAt: part ? now : soon, rows };
}

export const qualityToJson = (s: QualityState): string => JSON.stringify({ v: QUALITY_CACHE_V, ...s });
export function qualityFromJson(text: string | null): QualityState | null {
  try {
    const d = JSON.parse(text ?? '') as { v?: unknown; loadedAt?: unknown; rows?: unknown } | null;
    if (!d || d.v !== QUALITY_CACHE_V || typeof d.loadedAt !== 'number' || !d.rows || typeof d.rows !== 'object' || Array.isArray(d.rows)) return null;
    return { loadedAt: d.loadedAt, rows: d.rows as Record<string, QualityRaw> };
  } catch {
    return null;
  }
}

export const QUALITY = createUniverseFeed<QualityState>(QUALITY_CACHE_KEY, (fetcher, now, prev) => loadQuality(fetcher, now, prev), qualityToJson, qualityFromJson);

const made = new WeakMap<Record<string, QualityRaw>, Map<string, QualityFacts>>();
/** the facts of a symbol, worked out once a load; undefined when the files have no such company */
export function factsOf(state: QualityState | null, symbol: string): QualityFacts | undefined {
  if (!state) return undefined;
  let map = made.get(state.rows);
  if (!map) { map = new Map(); made.set(state.rows, map); }
  const kept = map.get(symbol);
  if (kept) return kept;
  if (!Object.prototype.hasOwnProperty.call(state.rows, symbol)) return undefined;
  const f = qualityFacts(symbol, state.rows[symbol]!);
  map.set(symbol, f);
  return f;
}

/** The held stocks with their quality facts put on (a share class by any of its spellings); the same array back when nothing changes */
export function withQuality(ps: Position[], state: QualityState | null): Position[] {
  if (!state) return ps;
  let changed = false;
  const out = ps.map((p) => {
    if (p.kind !== 'position' || kindOf(p) !== 'stock') return p;
    const symbol = rangeTickers(p.symbol).find((s) => Object.prototype.hasOwnProperty.call(state.rows, s));
    const facts = symbol === undefined ? undefined : factsOf(state, symbol);
    if (facts === p.quality) return p;
    changed = true;
    const next: Position = { ...p, quality: facts };
    if (!facts) delete next.quality;
    return next;
  });
  return changed ? out : ps;
}

/** a company with at least one criterion that has a value; a shell with none is not a row of the screener */
const judged = (f: QualityFacts): boolean => QUALITY_CRITERIA.some((c) => c.id !== 'fcfPayoutRatio' && c.id !== 'dpsStable5Y' && c.value(f, {}) !== null);

/** every company of the files as a row of the Positions shape, so the rules, the columns and the screens of Positions work on it as they are */
export function universeRows(state: QualityState | null): Position[] {
  if (!state) return [];
  const out: Position[] = [];
  Object.keys(state.rows).forEach((symbol) => {
    const quality = factsOf(state, symbol)!;
    if (!judged(quality)) return;
    out.push({ account: '', kind: 'position', symbol, description: quality.name, securityType: 'Equity', ...(quality.sector === null ? {} : { sector: quality.sector }), fields: {}, quality });
  });
  return out;
}
