/// <reference lib="esnext" />
// The price ranges 1W to 10Y of held funds, once a day (owner 2026-12-06: range columns in Positions "with the same logic
// as 52W range"; shared/price-ranges.ts has the rules). The Stocks app and the ETF brands publish ranges for stocks and
// ETFs; what neither lists (mutual funds and the rest, kindOf 'other') is read here from Fidelity's own price history.
// READ ONLY: the same GET of the quote pages' price chart the betas use (shared/chart.ts), 10 years of daily closes, 5
// symbols a request, through GM_xmlhttpRequest with the owner's session, and nothing else is ever asked from here
// (`rangesAllowed`). Due by the time since the last run only, 24 hours (never the clock or market hours). A symbol that
// fails today keeps yesterday's entry; a failure never touches the positions read. The same closes also give the candles
// D W M Q Y and the old ATH (shared/price-candles.ts candlesOf, owner 2026-12-08: a week candle from the closes Monday to
// Friday, the daily chart a line of closes), and the viewer adds the held stocks and ETFs no published feed has
// (`extra`, the feedless list it hands over: shared/bridge.ts accounts:feedless), so their columns are not "--" either
import { askable } from '../shared/beta';
import { chartAllowed, chartUrl, parseChart, parseJsonp } from '../shared/chart';
import type { Finding } from '../shared/contract';
import type { Dataset } from '../shared/model';
import { candlesOf, type SymbolCandles } from '../shared/price-candles';
import { priceRanges, type SymbolRanges } from '../shared/price-ranges';
import { kindOf } from '../shared/security-kind';
import type { FetchLike } from '../shared/sheets/client';
import { olderThan } from './schedule';

export const RANGES_BATCH = 5; // symbols per price history request (seen live 2026-12-06: 5 work, about 250 KB each for 10 years)
const RANGES_READ_GAP_MS = 24 * 60 * 60_000; // once a day, by the time since the last run
const RANGES_YEARS = 10; // the longest window, 10Y, plus RANGES_SLACK_DAYS so its first day is surely inside
const RANGES_SLACK_DAYS = 10;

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

/** the feedless list as stored (FEEDLESS_KEY): symbols only, anything else is no list */
export const feedlessOf = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((s): s is string => typeof s === 'string') : []);

/**
 * The held securities to ask for: not pending, not the cash core, a symbol worth asking for, and either neither a stock nor
 * an ETF or in `extra` (the viewer's feedless list: only what is held is asked, whatever a page posts)
 */
export function rangeSymbols(ds: Dataset, extra: readonly string[] = []): string[] {
  const out = new Set<string>();
  const wanted = new Set(extra);
  ds.positions.forEach((p) => { if (p.kind === 'position' && p.symbol && askable(p.symbol) && (kindOf(p) === 'other' || wanted.has(p.symbol))) out.add(p.symbol); });
  return Array.from(out).sort();
}

/** due when there is a security to ask for and the last run is 24 hours old (or there was none), or one was not asked yet */
export function rangesDue(ds: Dataset | null, now: Date, extra: readonly string[] = []): boolean {
  if (!ds) return false;
  const ask = rangeSymbols(ds, extra);
  if (!ask.length) return false;
  const asked = ds.rangesAsked ?? [];
  return olderThan(ds.rangesAt, now, RANGES_READ_GAP_MS) || ask.some((s) => asked.indexOf(s) < 0);
}

const chunks = <T>(xs: T[], n: number): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const message = (err: unknown): string => (err instanceof Error ? err.message : String(err)).slice(0, 200);

// found: funds with ranges (today's or kept), asked: funds asked for, today: funds that got ranges in this run; symbols:
// the ones asked for (Dataset.rangesAsked)
interface RangesRun { ranges: Record<string, SymbolRanges>; candles: Record<string, SymbolCandles>; symbols: string[]; found: number; asked: number; today: number; problems: Finding[] }

/**
 * The ranges and the candles of the held funds; `prev`, `prevCandles`: the entries of the last run, kept for a fund that
 * fails today; `extra`: the viewer's feedless list (rangeSymbols)
 */
export async function readRanges(ds: Dataset, prev: Record<string, SymbolRanges> | undefined, request: RangesRequest, now: Date, extra: readonly string[] = [], prevCandles?: Record<string, SymbolCandles>): Promise<RangesRun> {
  const ask = rangeSymbols(ds, extra);
  const from = new Date(now.getFullYear() - RANGES_YEARS, now.getMonth(), now.getDate() - RANGES_SLACK_DAYS);
  const fresh: Record<string, SymbolRanges> = {};
  const freshCandles: Record<string, SymbolCandles> = {};
  const problems: Finding[] = [];
  for (const batch of chunks(ask, RANGES_BATCH)) {
    try {
      const series = parseChart(parseJsonp(await request(chartUrl(batch, from, now, 'DAILY'))));
      batch.forEach((s) => {
        const r = series[s] ? priceRanges(series[s]!.bars) : null;
        if (r) fresh[s] = { ...r, source: 'fidelity' };
        const c = series[s] ? candlesOf(series[s]!.bars) : null;
        if (c) freshCandles[s] = { ...c, source: 'fidelity' };
      });
    } catch (err) {
      if (!problems.length) problems.push({ id: 'ranges.chart', level: 'error', problem: message(err) });
    }
  }
  // today's entry, else yesterday's; a fund no longer held drops out
  const ranges: Record<string, SymbolRanges> = {};
  const candles: Record<string, SymbolCandles> = {};
  ask.forEach((s) => {
    const r = fresh[s] ?? prev?.[s];
    if (r) ranges[s] = r;
    const c = freshCandles[s] ?? prevCandles?.[s];
    if (c) candles[s] = c;
  });
  return { ranges, candles, symbols: ask, found: Object.keys(ranges).length, asked: ask.length, today: Object.keys(fresh).length, problems };
}
