/// <reference lib="esnext" />
// The dividends per share of each calendar year of the held stocks, for AVG DGR 5Y and Min DGR 5Y (app/dividend-columns.ts):
// `market.annualDps` of the company files of the Stocks app (`api/stocks/companies/<T>/meta.json`, split adjusted). Read only
// while one of those columns is used, at most once a day, a few files at a time, and kept in the viewer's IndexedDB. No
// published file has the yearly payments of a fund, so a fund has none
import type { AnnualDps, Position } from '../../shared/model';
import { rangeTickers } from '../../shared/price-ranges';
import { ANNUAL_GAP_MS, ANNUAL_PARALLEL, annualToRead, createDailyFeed, pooled } from './annual-feed';
import { FEED_RETRY_MS, stocksUrl, type Fetcher } from './feeds';

export interface DpsState { loadedAt: number; asked: string[]; entries: Record<string, AnnualDps> }
/** the years kept of a file: the growth reads seven full ones */
const KEEP = 10;

const clean = (asOf: unknown, years: unknown): AnnualDps | null => {
  if (typeof asOf !== 'string' || !/^\d{4}-/.test(asOf) || !Array.isArray(years)) return null;
  const list = years.filter((y): y is [number, number] => Array.isArray(y) && Number.isInteger(y[0]) && typeof y[1] === 'number' && Number.isFinite(y[1]) && y[1] > 0);
  return { asOf, years: list.sort((a, b) => b[0] - a[0]).slice(0, KEEP) };
};
/** `market` of a company file; null for another shape */
export function parseDps(doc: unknown): AnnualDps | null {
  const m = (doc as { market?: { asOfDate?: unknown; annualDps?: unknown } } | null)?.market;
  if (!m || !Array.isArray(m.annualDps)) return null;
  return clean(m.asOfDate, m.annualDps.map((x: { year?: unknown; dps?: unknown } | null) => [x?.year, x?.dps]));
}

/** reads the files annualToRead names; no answer at all (offline) keeps the earlier state and is tried again in 10 minutes */
export async function loadDps(symbols: string[], fetcher: Fetcher, now: number, prev: DpsState | null): Promise<DpsState> {
  const want = annualToRead(prev, symbols, now);
  if (!want.length) return prev ?? { loadedAt: now, asked: [], entries: {} };
  const whole = want.length === symbols.length || !prev;
  let reached = false;
  const got = await pooled(want, ANNUAL_PARALLEL, async (s) => {
    for (const name of rangeTickers(s)) {
      try {
        const r = await fetcher(stocksUrl(`companies/${encodeURIComponent(name)}/meta.json`), { cache: 'no-cache' });
        reached = true;
        if (r.ok) return parseDps(await r.json());
      } catch { /* no answer: the next spelling, then nothing for this one */ }
    }
    return null;
  });
  if (!reached) return !whole ? prev! : { loadedAt: now - ANNUAL_GAP_MS + FEED_RETRY_MS, asked: symbols.slice(), entries: prev?.entries ?? {} };
  const entries: Record<string, AnnualDps> = whole ? {} : { ...prev!.entries };
  want.forEach((s, i) => { const d = got[i]; if (d) entries[s] = d; });
  return { loadedAt: whole ? now : prev!.loadedAt, asked: whole ? want : prev!.asked.concat(want), entries };
}

export const DPS_CACHE_KEY = 'annual-dps';
export const dpsToJson = (s: DpsState): string => JSON.stringify({ v: 1, ...s });
export function dpsFromJson(text: string | null): DpsState | null {
  try {
    const d = JSON.parse(text ?? '') as { v?: unknown; loadedAt?: unknown; asked?: unknown; entries?: unknown } | null;
    if (!d || d.v !== 1 || typeof d.loadedAt !== 'number' || !Array.isArray(d.asked) || !d.entries || typeof d.entries !== 'object') return null;
    const entries: Record<string, AnnualDps> = {};
    Object.entries(d.entries as Record<string, { asOf?: unknown; years?: unknown } | null>).forEach(([k, v]) => { const x = clean(v?.asOf, v?.years); if (x) entries[k] = x; });
    return { loadedAt: d.loadedAt, asked: d.asked.filter((s): s is string => typeof s === 'string'), entries };
  } catch {
    return null;
  }
}
export const DPS = createDailyFeed<DpsState>({ key: DPS_CACHE_KEY, what: 'yearly dividends', load: loadDps, toJson: dpsToJson, fromJson: dpsFromJson });

/** the positions with the yearly dividends of their stock put on; the same array back when nothing was read */
export const withDps = (ps: Position[], state: DpsState | null): Position[] =>
  (state ? ps.map((p) => { const dps = p.kind === 'position' ? state.entries[p.symbol] : undefined; return dps ? { ...p, dps } : p; }) : ps);
