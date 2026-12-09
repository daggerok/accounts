/// <reference lib="esnext" />
// The last three candles of five timeframes and the old all-time high per symbol, by daily closes (owner 2026-12-07,
// plan swing-low-screener section 0: closes only, confirmed signals only, D W M Q Y plus ATH). The Stocks app and the ETF
// brands publish `api/<feed>/candles.json` in the format of the workspace pattern candles-feed; this is its reader:
// the feed parser and the pure rules (sessionDate, candleView, candleSignals, athView) the Positions columns PDL % ... PYH %,
// ATH % and Sweep are drawn from. Framework free; every date is a `YYYY-MM-DD` string, its math in UTC (shared/dates.ts)
import { addDays, addMonths } from './dates';
import { pickEntry, splitGuard, type RangeSource } from './price-ranges';

export type Timeframe = 'D' | 'W' | 'M' | 'Q' | 'Y';
const TIMEFRAMES: readonly Timeframe[] = ['D', 'W', 'M', 'Q', 'Y'];
/** a candle by daily closes: its period start, the lowest close, the highest close, the last close */
export type Candle = [start: string, low: number, high: number, close: number];
type Three = [Candle | null, Candle | null, Candle | null];
type Ath = [price: number, date: string];
/** one symbol's entry: three candles a timeframe, oldest first (before the previous, the previous, the current) */
export interface SymbolCandles {
  asOf: string; close: number; since: string;
  D: Three; W: Three; M: Three; Q: Three; Y: Three;
  /** the highest close before the previous month and before the current month */
  ath: [Ath | null, Ath | null];
  source: RangeSource;
}
type Signal = 'sweptHigh' | 'aboveHigh' | 'sweptLow' | 'belowLow';
interface CandleView { rolled: boolean; stale: string | null; before: Candle | null; previous: Candle | null; current: Candle | null; partial: boolean }
interface AthView { stale: string | null; old: Ath | null; level: number | null; signal: 'sweptAth' | 'aboveAth' | null }

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isPrice = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0;
const isDay = (x: unknown): x is string => typeof x === 'string' && DAY.test(x);
const weekday = (iso: string): number => new Date(`${iso}T00:00:00Z`).getUTCDay();
const MONTHS: Record<Exclude<Timeframe, 'D' | 'W'>, number> = { M: 1, Q: 3, Y: 12 };

/** the first day of the period of `tf` that holds `date`: D the date, W its Monday, M Q Y the first day of the month, quarter, year */
export function periodStart(tf: Timeframe, date: string): string {
  if (tf === 'D') return date;
  if (tf === 'W') return addDays(date, -((weekday(date) + 6) % 7));
  const y = date.slice(0, 4);
  const m = Number(date.slice(5, 7));
  if (tf === 'M') return `${date.slice(0, 7)}-01`;
  if (tf === 'Q') return `${y}-${String(m - ((m - 1) % 3)).padStart(2, '0')}-01`;
  return `${y}-01-01`;
}
/** the start of the period `n` periods after (before, for a negative `n`) the one starting on `start` */
function shiftStart(tf: Timeframe, start: string, n: number): string {
  if (tf === 'D') return addDays(start, n);
  if (tf === 'W') return addDays(start, 7 * n);
  return addMonths(start, MONTHS[tf] * n);
}
/** the period before the one starting on `start` */
export const previousStart = (tf: Timeframe, start: string): string => shiftStart(tf, start, -1);
/** the last day of the period starting on `start` (a day candle: the day itself) */
export const periodEnd = (tf: Timeframe, start: string): string => (tf === 'D' ? start : addDays(shiftStart(tf, start, 1), -1));

/** the calendar date in New York (America/New_York) of a moment, `YYYY-MM-DD`: the `today` of the reader rules */
export function nyDate(at: number = Date.now()): string {
  // en-CA writes the ISO order
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at));
}

/** rule 1: `today` on Monday to Friday, else the next Monday (on a weekend the finished week already counts as closed) */
export function sessionDate(today: string): string {
  const d = weekday(today);
  return d === 6 ? addDays(today, 2) : d === 0 ? addDays(today, 1) : today;
}
/** the Monday to Friday dates strictly between two dates */
export function workdaysBetween(from: string, to: string): number {
  let n = 0;
  for (let d = addDays(from, 1); d < to && n < 3; d = addDays(d, 1)) { const w = weekday(d); if (w !== 0 && w !== 6) n += 1; }
  return n;
}

/** rule 2: the candles of a timeframe as of `today` (the New York date): as written, rolled one period on, or stale */
export function candleView(entry: SymbolCandles, tf: Timeframe, today: string): CandleView {
  const [b, p, c] = entry[tf];
  const session = sessionDate(today);
  const cur = periodStart(tf, entry.asOf);
  const now = periodStart(tf, session);
  const partial = (prev: Candle | null): boolean => !!prev && tf !== 'D' && entry.since > prev[0];
  if (now <= cur) return { rolled: false, stale: null, before: b, previous: p, current: c, partial: partial(p) };
  const next = tf === 'D' || now === shiftStart(tf, cur, 1);
  if (next && workdaysBetween(entry.asOf, session) <= 1) return { rolled: true, stale: null, before: p, previous: c, current: null, partial: partial(c) };
  return { rolled: true, stale: `feed ends ${entry.asOf}`, before: null, previous: null, current: null, partial: false };
}

/** rule 3: the confirmed signals of the last closed candle against the one before it, the high side first */
export function candleSignals(view: CandleView): Signal[] {
  const P = view.previous;
  const B = view.before;
  if (!P || !B) return [];
  const out: Signal[] = [];
  if (P[2] > B[2] && P[3] < B[2]) out.push('sweptHigh'); else if (P[3] >= B[2]) out.push('aboveHigh');
  if (P[1] < B[1] && P[3] > B[1]) out.push('sweptLow'); else if (P[3] <= B[1]) out.push('belowLow');
  return out;
}

/** rule 5: the ATH that stood before the last closed month, its signal, and the ATH by closes the feed knows */
export function athView(entry: SymbolCandles, today: string): AthView {
  const m = candleView(entry, 'M', today);
  if (m.stale) return { stale: m.stale, old: null, level: null, signal: null };
  const old = m.rolled ? entry.ath[1] : entry.ath[0];
  const P = m.previous;
  const signal = !old || !P ? null : P[2] > old[0] && P[3] < old[0] ? 'sweptAth' : P[3] >= old[0] ? 'aboveAth' : null;
  const known = [entry.ath[1]?.[0], entry.M[2]?.[2]].filter((x): x is number => typeof x === 'number');
  return { stale: null, old, level: known.length ? Math.max(...known) : null, signal };
}

// ---- the Positions cells -------------------------------------------------------------------------------------------

/** why a level cell is "--": no entry for the symbol, the feed is late, the period had no closes, or the symbol was not listed yet */
type NoLevel = 'none' | 'stale' | 'empty' | 'young' | 'price';
export interface Level { value: number | null; level: number | null; candle: Candle | null; partial: boolean; why: NoLevel | null; asOf: string | null }
const noLevel = (why: NoLevel, asOf: string | null = null): Level => ({ value: null, level: null, candle: null, partial: false, why, asOf });

/**
 * Rule 4: `P<tf>L %` (side L) or `P<tf>H %` (side H), the live last price against the previous candle of the view:
 * (last / level - 1) x 100; a missing candle or price is "--" with the reason
 */
export function levelPct(entry: SymbolCandles | null | undefined, tf: Timeframe, side: 'L' | 'H', last: number | undefined, today: string): Level {
  if (!entry) return noLevel('none');
  const v = candleView(entry, tf, today);
  if (v.stale) return noLevel('stale', entry.asOf);
  const P = v.previous;
  if (!P) {
    // the previous period: before the listing, or a period without closes (a holiday week of a thin fund)
    const start = v.rolled ? periodStart(tf, entry.asOf) : previousStart(tf, periodStart(tf, entry.asOf));
    return noLevel(entry.since > periodEnd(tf, start) ? 'young' : 'empty', entry.asOf);
  }
  const level = side === 'L' ? P[1] : P[2];
  if (!isPrice(last)) return { value: null, level, candle: P, partial: v.partial, why: 'price', asOf: entry.asOf };
  return { value: (last / level - 1) * 100, level, candle: P, partial: v.partial, why: null, asOf: entry.asOf };
}

/** `ATH %`: the last price against the ATH by closes the feed knows, (last / max(level, last) - 1) x 100, never above 0 */
export function athPct(entry: SymbolCandles | null | undefined, last: number | undefined, today: string): Level {
  if (!entry) return noLevel('none');
  const a = athView(entry, today);
  if (a.stale) return noLevel('stale', entry.asOf);
  if (a.level === null) return noLevel('young', entry.asOf);
  if (!isPrice(last)) return { value: null, level: a.level, candle: null, partial: false, why: 'price', asOf: entry.asOf };
  return { value: (last / Math.max(a.level, last) - 1) * 100, level: a.level, candle: null, partial: false, why: null, asOf: entry.asOf };
}

// ---- the Sweep chips -----------------------------------------------------------------------------------------------

/** the chips, in the order of the filter list: no D chips (a day has one close, so it never sweeps by closes) */
export const SWEEP_CHIPS = ['PWL', 'PWH', 'PML', 'PMH', 'PQL', 'PQH', 'PYL', 'PYH', 'ATH'] as const;
export type SweepChip = (typeof SWEEP_CHIPS)[number];
/** the chips that say "consider taking profit" (a high swept and closed back under); the rest say "buy the dip" */
export const isSellChip = (chip: SweepChip): boolean => chip === 'ATH' || chip.endsWith('H');
/** one confirmed sweep: the level swept, the closed candle's extreme close beyond it and its close back inside */
export interface Sweep { chip: SweepChip; tf: Exclude<Timeframe, 'D'> | 'ATH'; side: 'low' | 'high'; level: number; extreme: number; close: number; start: string; end: string; partial: boolean }
const SWEEP_TFS: ReadonlyArray<Exclude<Timeframe, 'D'>> = ['Y', 'Q', 'M', 'W'];
const WEIGHT: Record<Sweep['tf'], number> = { ATH: 5, Y: 4, Q: 3, M: 2, W: 1 };

/** the confirmed sweeps of a symbol as of `today`, the strongest first: ATH, then Y Q M W, in each the high side first */
export function sweeps(entry: SymbolCandles | null | undefined, today: string): Sweep[] {
  if (!entry) return [];
  const out: Sweep[] = [];
  const a = athView(entry, today);
  const month = candleView(entry, 'M', today);
  if (a.signal === 'sweptAth' && a.old && month.previous) {
    const P = month.previous;
    out.push({ chip: 'ATH', tf: 'ATH', side: 'high', level: a.old[0], extreme: P[2], close: P[3], start: P[0], end: periodEnd('M', P[0]), partial: month.partial });
  }
  SWEEP_TFS.forEach((tf) => {
    const v = candleView(entry, tf, today);
    const P = v.previous;
    const B = v.before;
    if (!P || !B) return;
    const signals = candleSignals(v);
    const base = { tf, close: P[3], start: P[0], end: periodEnd(tf, P[0]), partial: v.partial };
    if (signals.indexOf('sweptHigh') >= 0) out.push({ ...base, chip: `P${tf}H` as SweepChip, side: 'high', level: B[2], extreme: P[2] });
    if (signals.indexOf('sweptLow') >= 0) out.push({ ...base, chip: `P${tf}L` as SweepChip, side: 'low', level: B[1], extreme: P[1] });
  });
  return out;
}

/**
 * The strength of a list of sweeps, larger = stronger: the highest timeframe first (ATH, Y, Q, M, W), then the count. A
 * timeframe holds at most two chips, so 6^weight keeps one chip of a higher timeframe above any number of lower ones
 */
export const sweepRank = (list: readonly Sweep[]): number => list.reduce((sum, s) => sum + 6 ** WEIGHT[s.tf], 0);
/** the cell text of a list: the chips joined by a space, as the cell shows them */
export const sweepText = (list: readonly Sweep[]): string => list.map((s) => s.chip).join(' ');

// ---- the feed ------------------------------------------------------------------------------------------------------

const candleOf = (x: unknown): Candle | null | undefined => {
  if (x === null) return null;
  if (!Array.isArray(x) || x.length !== 4 || !isDay(x[0]) || !isPrice(x[1]) || !isPrice(x[2]) || !isPrice(x[3])) return undefined;
  return [x[0], x[1], x[2], x[3]];
};
const threeOf = (x: unknown): Three | undefined => {
  if (!Array.isArray(x) || x.length !== 3) return undefined;
  const c = x.map(candleOf);
  return c.some((v) => v === undefined) ? undefined : (c as Three);
};
const athOf = (x: unknown): Ath | null | undefined => {
  if (x === null) return null;
  return Array.isArray(x) && x.length === 2 && isPrice(x[0]) && isDay(x[1]) ? [x[0], x[1]] : undefined;
};

/** one entry of a feed (or of the userscript's own map), or null when any part of it is not of the format */
export function cleanEntry(raw: unknown, source: RangeSource): SymbolCandles | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const e = raw as Record<string, unknown>;
  if (!isDay(e.asOf) || !isDay(e.since) || !isPrice(e.close)) return null;
  const tfs = TIMEFRAMES.map((tf) => threeOf(e[tf]));
  if (tfs.some((v) => v === undefined)) return null;
  if (!Array.isArray(e.ath) || e.ath.length !== 2) return null;
  const ath = e.ath.map(athOf);
  if (ath.some((v) => v === undefined)) return null;
  const [D, W, M, Q, Y] = tfs as Three[];
  return { asOf: e.asOf, close: e.close, since: e.since, D: D!, W: W!, M: M!, Q: Q!, Y: Y!, ath: ath as SymbolCandles['ath'], source };
}

/**
 * The entries of a `candles.json`, each checked (shaped like parseRangesFeed): an entry with a bad date, a candle that is
 * not `[ISO date, 3 prices]` or null, or a timeframe with other than three candles is dropped. A foreign shape gives no
 * entries, never an exception
 */
export function parseCandlesFeed(json: unknown, source: RangeSource): Record<string, SymbolCandles> {
  const out: Record<string, SymbolCandles> = {};
  if (!json || typeof json !== 'object') return out;
  const all = (json as { candles?: unknown }).candles;
  if (!all || typeof all !== 'object' || Array.isArray(all)) return out;
  Object.keys(all).forEach((symbol) => { const e = cleanEntry((all as Record<string, unknown>)[symbol], source); if (e) out[symbol] = e; });
  return out;
}
/** an entry back in the feed's shape (no source), for the cache */
export const feedEntry = (e: SymbolCandles): Omit<SymbolCandles, 'source'> => ({ asOf: e.asOf, close: e.close, since: e.since, D: e.D, W: e.W, M: e.M, Q: e.Q, Y: e.Y, ath: e.ath });

/**
 * the candles of one symbol from the first source that has it, with the 50% guard of the ranges and, given `today` and
 * Fidelity's previous close, their split guard (shared/price-ranges.ts pickEntry, splitGuard)
 */
export const pickCandles = (symbol: string, lastPrice: number | undefined, sources: ReadonlyArray<Record<string, SymbolCandles> | undefined>, today?: string, prevClose?: number): SymbolCandles | null =>
  pickEntry(symbol, lastPrice, sources, splitGuard(lastPrice, prevClose, today));

// ---- the writer ----------------------------------------------------------------------------------------------------

const round4 = (x: number): number => Math.round(x * 1e4) / 1e4;
/**
 * The entry of one symbol from its daily closes, the writer rules of the pattern candles-feed (the same as the ETF brands'
 * candles block and the Stocks app): any order, a repeated date keeps the last bar, bars without an ISO date or a positive
 * close dropped. D: the last three closes, each its own candle (a day is one close: the daily chart is a line of closes);
 * W M Q Y: the period of the last bar, the one before it and one more back, each the lowest, the highest and the last
 * close of its bars (a week: Monday to Friday), null when it has none. ath: the highest close before the previous and
 * before the current month (the earliest of equal closes). Null under 2 bars. The userscript builds these for the held
 * securities no published feed has, from Fidelity's 10 years of daily closes (userscript/ranges-sync.ts)
 */
export function candlesOf(bars: ReadonlyArray<{ date: string; close: number }>): Omit<SymbolCandles, 'source'> | null {
  const byDate = new Map<string, number>();
  bars.forEach((b) => { if (b && isDay(b.date) && isPrice(b.close)) byDate.set(b.date, b.close); });
  const days = Array.from(byDate.keys()).sort();
  if (days.length < 2) return null;
  const last = days[days.length - 1]!;
  const close = (d: string): number => round4(byDate.get(d)!);
  const D = [3, 2, 1].map((k) => { const d = days[days.length - k]; return d ? ([d, close(d), close(d), close(d)] as Candle) : null; }) as Three;
  const periods = (tf: Exclude<Timeframe, 'D'>): Three => {
    const current = periodStart(tf, last);
    return [2, 1, 0].map((back) => {
      const start = shiftStart(tf, current, -back);
      const next = shiftStart(tf, current, 1 - back);
      const inside = days.filter((d) => d >= start && d < next);
      if (!inside.length) return null;
      const closes = inside.map((d) => byDate.get(d)!);
      return [start, round4(Math.min(...closes)), round4(Math.max(...closes)), close(inside[inside.length - 1]!)] as Candle;
    }) as Three;
  };
  const month = periodStart('M', last);
  const athBefore = (limit: string): Ath | null => {
    let best: Ath | null = null;
    days.forEach((d) => { if (d < limit && (!best || byDate.get(d)! > best[0])) best = [byDate.get(d)!, d]; });
    return best ? [round4((best as Ath)[0]), (best as Ath)[1]] : null;
  };
  return { asOf: last, close: close(last), since: days[0]!, D, W: periods('W'), M: periods('M'), Q: periods('Q'), Y: periods('Y'), ath: [athBefore(shiftStart('M', month, -1)), athBefore(month)] };
}
