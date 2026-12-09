/// <reference lib="esnext" />
// Price ranges of nine windows per symbol, 1W to 10Y (owner 2026-12-06: range columns in Positions "with the same logic
// as 52W range"). One file format and one set of rules for every source, the workspace pattern price-ranges-feed: the
// Stocks app and the ETF brands publish `api/<feed>/ranges.json`, the userscript builds the same entry from Fidelity's
// daily price history for held funds (userscript/ranges-sync.ts). Framework free: the viewer and the userscript use it
import { sessionDate, workdaysBetween } from './price-candles';
import { two } from './dates';

export const RANGE_WINDOWS = ['1W', '1M', '1Q', '6M', '1Y', '2Y', '3Y', '5Y', '10Y'] as const;
export type RangeWindow = (typeof RANGE_WINDOWS)[number];
/** where an entry came from, in the order of priority (pickRanges) */
export type RangeSource = 'stocks' | 'etfs' | 'fidelity';

/** one symbol's ranges: `low` and `high` hold one value per window of RANGE_WINDOWS, null where the history is too short */
export interface SymbolRanges {
  asOf: string; // the day of the last close, YYYY-MM-DD
  close: number; // the last close
  since: string; // the day of the first close
  low: Array<number | null>;
  high: Array<number | null>;
  source: RangeSource;
}
export interface DailyBar { date: string; close: number }

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS: Record<RangeWindow, number> = { '1W': 0, '1M': 1, '1Q': 3, '6M': 6, '1Y': 12, '2Y': 24, '3Y': 36, '5Y': 60, '10Y': 120 };
const round4 = (x: number): number => Math.round(x * 1e4) / 1e4;
const isPrice = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0;

/**
 * The first day of a window ending on `lastDate`: 1W = 7 days before; the others that many calendar months before, the
 * day clipped to the end of a shorter month (2026-10-31 minus 1M = 2026-09-30)
 */
export function rangeStart(lastDate: string, w: RangeWindow): string {
  const [y, m, d] = lastDate.split('-').map(Number) as [number, number, number];
  if (w === '1W') {
    const t = new Date(Date.UTC(y, m - 1, d - 7));
    return `${t.getUTCFullYear()}-${two(t.getUTCMonth() + 1)}-${two(t.getUTCDate())}`;
  }
  const at = y * 12 + (m - 1) - MONTHS[w];
  const ny = Math.floor(at / 12);
  const nm = (at % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${two(nm)}-${two(Math.min(d, last))}`;
}

/**
 * The entry of one symbol from its daily closes (the pattern's window rules): sorted by date, the last bar of a repeated
 * date kept, bars without a positive close dropped; a window is every bar from its start day on and counts only when the
 * history reaches back to that day; under 2 bars no entry
 */
export function priceRanges(bars: readonly DailyBar[]): Omit<SymbolRanges, 'source'> | null {
  const byDate = new Map<string, number>();
  bars.forEach((b) => { if (b && typeof b.date === 'string' && DAY.test(b.date) && isPrice(b.close)) byDate.set(b.date, b.close); });
  const days = Array.from(byDate.keys()).sort();
  if (days.length < 2) return null;
  const first = days[0]!;
  const lastDate = days[days.length - 1]!;
  const low: Array<number | null> = [];
  const high: Array<number | null> = [];
  RANGE_WINDOWS.forEach((w) => {
    const start = rangeStart(lastDate, w);
    if (first > start) { low.push(null); high.push(null); return; }
    let lo = Infinity;
    let hi = -Infinity;
    days.forEach((d) => { if (d >= start) { const c = byDate.get(d)!; if (c < lo) lo = c; if (c > hi) hi = c; } });
    low.push(round4(lo));
    high.push(round4(hi));
  });
  return { asOf: lastDate, close: round4(byDate.get(lastDate)!), since: first, low, high };
}

const value = (x: unknown): number | null | undefined => (x === null ? null : isPrice(x) ? x : undefined);
/**
 * The entries of a `ranges.json`: the windows found by their names (a window added later breaks nobody, one we know and
 * the file lacks is null), entries with a bad date, a bad close or arrays of another length dropped. A foreign shape gives
 * no entries, never an exception
 */
export function parseRangesFeed(json: unknown, source: RangeSource): Record<string, SymbolRanges> {
  const out: Record<string, SymbolRanges> = {};
  if (!json || typeof json !== 'object') return out;
  const doc = json as { windows?: unknown; ranges?: unknown };
  if (!Array.isArray(doc.windows) || !doc.ranges || typeof doc.ranges !== 'object' || Array.isArray(doc.ranges)) return out;
  const names = doc.windows as unknown[];
  const at = RANGE_WINDOWS.map((w) => names.indexOf(w));
  const ranges = doc.ranges as Record<string, unknown>;
  Object.keys(ranges).forEach((symbol) => {
    const e = ranges[symbol] as { asOf?: unknown; close?: unknown; since?: unknown; low?: unknown; high?: unknown } | null;
    if (!e || typeof e !== 'object') return;
    if (typeof e.asOf !== 'string' || !DAY.test(e.asOf) || typeof e.since !== 'string' || !DAY.test(e.since) || !isPrice(e.close)) return;
    if (!Array.isArray(e.low) || !Array.isArray(e.high) || e.low.length !== names.length || e.high.length !== names.length) return;
    const lows = e.low.map(value);
    const highs = e.high.map(value);
    if (lows.some((v) => v === undefined) || highs.some((v) => v === undefined)) return;
    out[symbol] = { asOf: e.asOf, close: e.close, since: e.since, low: at.map((i) => (i < 0 ? null : lows[i]!)), high: at.map((i) => (i < 0 ? null : highs[i]!)), source };
  });
  return out;
}

/**
 * The spellings of a symbol to look up, in order: as Fidelity gives it (a trailing * of a fund dropped); `/` and `.` as
 * `-` (BRK/B -> BRK-B, as the Stocks app and SEC write a class share); for 4+ letters the class-share form with a dash
 * before the last letter (BRKB -> BRK-B)
 */
export function rangeTickers(symbol: string): string[] {
  const s = (symbol ?? '').trim().replace(/\*+$/, '');
  if (!s) return [];
  const out = [s];
  const dashed = s.replace(/[/.]/g, '-');
  if (out.indexOf(dashed) < 0) out.push(dashed);
  if (s.length >= 4 && /^[A-Z]+$/.test(s)) out.push(`${s.slice(0, -1)}-${s.slice(-1)}`);
  return out;
}

/**
 * The entry of one symbol from the first source that has one of its spellings: own feeds first (Stocks, then a brand),
 * Fidelity's history last. An entry whose close is more than 50% away from the last price is skipped (a wrong ticker
 * match, or a split the feed does not have yet); no last price, no guard. `accept`: one more rule an entry must pass
 * (fresh enough, splitGuard). The ranges and the candles (shared/price-candles.ts) pick the same way (pattern
 * price-ranges-feed D6, candles-feed reader rule 6)
 */
export function pickEntry<E extends { close: number }>(symbol: string, lastPrice: number | undefined, sources: ReadonlyArray<Record<string, E> | undefined>, accept?: (e: E) => boolean): E | null {
  const names = rangeTickers(symbol);
  for (const src of sources) {
    if (!src) continue;
    for (const n of names) {
      const r = Object.prototype.hasOwnProperty.call(src, n) ? src[n] : undefined;
      if (r && (!accept || accept(r)) && (!isPrice(lastPrice) || Math.abs(lastPrice / r.close - 1) <= 0.5)) return r;
    }
  }
  return null;
}

/** Fidelity's previous close of a position: its last price minus the change of the day; undefined when either is missing */
export function prevCloseOf(p: { lastPrice?: number; lastPriceChange?: number }): number | undefined {
  const c = typeof p.lastPrice === 'number' && typeof p.lastPriceChange === 'number' ? p.lastPrice - p.lastPriceChange : NaN;
  return isPrice(c) ? c : undefined;
}

/** how far an entry of the last two sessions may be from the last price or the previous close (splitGuard) */
const SPLIT_TOLERANCE = 0.02;
/**
 * The split guard (review FIN9): the 50% guard lets a 2:1 or 3:2 split through (close 100, last price 50 or 67). Fidelity's
 * previous close (prevCloseOf) is already split-adjusted, a feed that has not seen the split is not. So an entry of the
 * last session or the one right before it (no workday between its day and the New York session date of `today`) must be
 * within 2% of the last price or of that previous close: a -9% day stays (its close is the previous close), a feed one day
 * behind a split is skipped. An older entry, or no last price, previous close or day, gets no such rule (undefined)
 */
export function splitGuard(lastPrice: number | undefined, prevClose: number | undefined, today: string | undefined): ((e: { asOf: string; close: number }) => boolean) | undefined {
  if (!isPrice(lastPrice) || !isPrice(prevClose) || !today) return undefined;
  const session = sessionDate(today);
  const near = (close: number, price: number): boolean => Math.abs(close / price - 1) <= SPLIT_TOLERANCE;
  return (e) => workdaysBetween(e.asOf, session) > 0 || near(e.close, lastPrice) || near(e.close, prevClose);
}

/**
 * the ranges of one symbol (pickEntry). With `today` (the New York date) an entry more than one workday behind the session
 * date is skipped, the rule of the candles (candleView): a stale feed does not win over a fresh one, all stale gives null;
 * with `prevClose` too (prevCloseOf) the split guard applies (splitGuard)
 */
export function pickRanges(symbol: string, lastPrice: number | undefined, sources: ReadonlyArray<Record<string, SymbolRanges> | undefined>, today?: string, prevClose?: number): SymbolRanges | null {
  if (!today) return pickEntry(symbol, lastPrice, sources);
  const session = sessionDate(today);
  const split = splitGuard(lastPrice, prevClose, today);
  return pickEntry(symbol, lastPrice, sources, (e) => workdaysBetween(e.asOf, session) <= 1 && (!split || split(e)));
}

/**
 * The low and high of one window, widened by the last price (the files hold closes up to their last update, the diamond
 * is Fidelity's live price: a new high today still sits inside the bar); null when the window is empty
 */
export function windowRange(r: SymbolRanges | null | undefined, w: RangeWindow, lastPrice?: number): { low: number; high: number } | null {
  if (!r) return null;
  const i = RANGE_WINDOWS.indexOf(w);
  const lo = r.low[i];
  const hi = r.high[i];
  if (typeof lo !== 'number' || typeof hi !== 'number') return null;
  return isPrice(lastPrice) ? { low: Math.min(lo, lastPrice), high: Math.max(hi, lastPrice) } : { low: lo, high: hi };
}

/**
 * A stored or read map of Fidelity's own entries (Dataset.ranges, written by the userscript in the windows of
 * RANGE_WINDOWS): the same checks as a feed, every entry marked 'fidelity'; nothing usable gives undefined
 */
export function cleanRanges(raw: unknown): Record<string, SymbolRanges> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  return parseRangesFeed({ windows: RANGE_WINDOWS, ranges: raw }, 'fidelity');
}
