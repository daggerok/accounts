/// <reference lib="esnext" />
// The price ranges 1W to 10Y of held funds, once a day (owner 2026-12-06: range columns in Positions "with the same logic
// as 52W range"; shared/price-ranges.ts has the rules). The Stocks app and the ETF brands publish ranges for stocks and
// ETFs; what neither lists (mutual funds and the rest, kindOf 'other') is read here from Fidelity's own price history.
// READ ONLY: the same GET of the quote pages' price chart the betas use (shared/chart.ts), 10 years of daily closes, 5
// symbols a request, through GM_xmlhttpRequest with the owner's session, and nothing else is ever asked from here
// (`rangesAllowed`). Due by the time since the last run only, 24 hours (never the clock or market hours). A symbol that
// fails today keeps yesterday's entry; a failure never touches the positions read
import { askable } from '../shared/beta';
import { chartAllowed, chartUrl, parseChart, parseJsonp } from '../shared/chart';
import type { Finding } from '../shared/contract';
import type { Dataset } from '../shared/model';
import { priceRanges, type SymbolRanges } from '../shared/price-ranges';
import { kindOf } from '../shared/security-kind';
import type { FetchLike } from '../shared/sheets/client';
import { olderThan } from './schedule';

export const RANGES_BATCH = 5; // symbols per price history request (seen live 2026-12-06: 5 work, about 250 KB each for 10 years)
export const RANGES_READ_GAP_MS = 24 * 60 * 60_000; // once a day, by the time since the last run
export const RANGES_YEARS = 10; // the longest window, 10Y, plus RANGES_SLACK_DAYS so its first day is surely inside
export const RANGES_SLACK_DAYS = 10;

export type RangesRequest = (url: string) => Promise<string>;

/** the only request this file may send: a GET of the price history */
export const rangesAllowed = chartAllowed;

/** the allowlisted read over a fetch (gmFetch in the script); anything else is refused before it leaves */
export function rangesRequest(fetcher: FetchLike): RangesRequest {
  return async (url) => {
    if (!rangesAllowed('GET', url)) throw new Error(`not allowed: GET ${url}`);
    const r = await fetcher(url, { method: 'GET', headers: { accept: '*/*' } });
    if (!r.ok) throw new Error(`${url.split('/').slice(2, 3).join('')} ${r.status}`);
    return r.text();
  };
}

/** the held securities to ask for: not pending, not the cash core, a symbol worth asking for, neither a stock nor an ETF */
export function rangeSymbols(ds: Dataset): string[] {
  const out = new Set<string>();
  ds.positions.forEach((p) => { if (p.kind === 'position' && p.symbol && askable(p.symbol) && kindOf(p) === 'other') out.add(p.symbol); });
  return Array.from(out).sort();
}

/** due when there is a fund to ask for and the last run is 24 hours old (or there was none) */
export const rangesDue = (ds: Dataset | null, now: Date): boolean => !!ds && rangeSymbols(ds).length > 0 && olderThan(ds.rangesAt, now, RANGES_READ_GAP_MS);

const chunks = <T>(xs: T[], n: number): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const message = (err: unknown): string => (err instanceof Error ? err.message : String(err)).slice(0, 200);

// found: funds with ranges (today's or kept), asked: funds asked for, today: funds that got ranges in this run
export interface RangesRun { ranges: Record<string, SymbolRanges>; found: number; asked: number; today: number; problems: Finding[] }

/** the ranges of the held funds; `prev`: the entries of the last run, kept for a fund that fails today */
export async function readRanges(ds: Dataset, prev: Record<string, SymbolRanges> | undefined, request: RangesRequest, now: Date): Promise<RangesRun> {
  const ask = rangeSymbols(ds);
  const from = new Date(now.getFullYear() - RANGES_YEARS, now.getMonth(), now.getDate() - RANGES_SLACK_DAYS);
  const fresh: Record<string, SymbolRanges> = {};
  const problems: Finding[] = [];
  for (const batch of chunks(ask, RANGES_BATCH)) {
    try {
      const series = parseChart(parseJsonp(await request(chartUrl(batch, from, now, 'DAILY'))));
      batch.forEach((s) => {
        const r = series[s] ? priceRanges(series[s]!.bars) : null;
        if (r) fresh[s] = { ...r, source: 'fidelity' };
      });
    } catch (err) {
      if (!problems.length) problems.push({ id: 'ranges.chart', level: 'error', problem: message(err) });
    }
  }
  // today's entry, else yesterday's; a fund no longer held drops out
  const ranges: Record<string, SymbolRanges> = {};
  ask.forEach((s) => { const r = fresh[s] ?? prev?.[s]; if (r) ranges[s] = r; });
  return { ranges, found: Object.keys(ranges).length, asked: ask.length, today: Object.keys(fresh).length, problems };
}
