/// <reference lib="esnext" />
// Where a price sits in its range, and the holdings and rows of the range tables (split from derive.ts, review TS8)
import type { Position } from '../../shared/model';
import { windowRange, type RangeWindow } from '../../shared/price-ranges';
import { bySymbol, near, securities } from './derive';
import { signedPct, signedUsd } from './format';

/** where a price sits between a low and a high, 0..1, or null (a missing end, or no room between them) */
export const posIn = (last?: number, low?: number, high?: number): number | null =>
  (low === undefined || high === undefined || last === undefined || high <= low ? null : Math.min(1, Math.max(0, (last - low) / (high - low))));

/** where the last price sits in the 52-week range, 0..1, or null */
export const rangePos = (p: Position): number | null => posIn(p.lastPrice, p.low52, p.high52);

/** the low and high of a price range window of the position, widened by its last price (shared/price-ranges.ts), or null */
export const windowOf = (p: Position, w: RangeWindow): { low: number; high: number } | null => windowRange(p.ranges ?? null, w, p.lastPrice);

/** where the last price sits in a price range window, 0..1, or null */
export const windowPos = (p: Position, w: RangeWindow): number | null => { const r = windowOf(p, w); return r ? posIn(p.lastPrice, r.low, r.high) : null; };

/**
 * A range column in percent (owner 2026-12-07: "all our ranges also should be % based, and not dollar amount based"):
 * where the last price sits in a price range window (the lowest and highest daily close of the window, widened by the
 * last price), 0 = at the low, 100 = at the high; null without that window. 52W range % is the 1Y window (owner
 * 2026-12-07: "implement 52W range % and that must be enabled by default")
 */
export const windowPct = (p: Position, w: RangeWindow): number | null => { const r = windowPos(p, w); return r === null ? null : r * 100; };

/**
 * How far the last price is from both ends of its 52-week range, in % of each end (the big 52-week table): `fromLow`
 * above the low (0 at the low, 0 when the low is not above 0), `fromHigh` below the high (0 at the high, else negative);
 * null without a range
 */
export function range52Pct(p: Position): { fromLow: number; fromHigh: number } | null {
  if (rangePos(p) === null) return null;
  return { fromLow: p.low52! > 0 ? (p.lastPrice! / p.low52! - 1) * 100 : 0, fromHigh: (p.lastPrice! / p.high52! - 1) * 100 };
}

/**
 * The same distances in dollars: `fromLow` = last price - low (0 at the low, else positive), `fromHigh` = last price -
 * high (0 at the high, else negative); null without a range
 */
export function range52Usd(p: Position): { fromLow: number; fromHigh: number } | null {
  if (rangePos(p) === null) return null;
  return { fromLow: p.lastPrice! - p.low52!, fromHigh: p.lastPrice! - p.high52! };
}

/**
 * The distance a ticker shows on the 52-week card and in the window columns: `high` = from the 52-week high, `low` =
 * from the low, as a signed % or as signed dollars; "--" without a range
 */
export function rangeDistance(p: Position, side: 'high' | 'low', by: 'pct' | 'usd'): string {
  const d = by === 'usd' ? range52Usd(p) : range52Pct(p);
  if (!d) return signedPct(null);
  const n = side === 'high' ? d.fromHigh : d.fromLow;
  return by === 'usd' ? signedUsd(n) : signedPct(n);
}

/** The % distance on the 52-week card sits in parentheses, "(-8.33%)"; dollars and "--" stay bare */
export function cardDistance(p: Position, side: 'high' | 'low', by: 'pct' | 'usd'): string {
  return parenPct(rangeDistance(p, side, by), by);
}

/** the one rule of the parentheses: a % text gets them, dollars and "--" stay bare */
export function parenPct(s: string, by: 'pct' | 'usd'): string {
  return by === 'usd' || s === signedPct(null) ? s : `(${s})`;
}

/** the same distance for a row of the ⤢ 52-week table, in the card's form: "(-8.33%)", "+$15.00" */
export function rowDistance(r: RangeRow, side: 'high' | 'low', by: 'pct' | 'usd'): string {
  const n = by === 'usd' ? (side === 'high' ? r.fromHighUsd : r.fromLowUsd) : (side === 'high' ? r.fromHigh : r.fromLow);
  return parenPct(by === 'usd' ? signedUsd(n) : signedPct(n), by);
}

/** near a 52-week high or low (within `within` of the range) */
export function near52(ps: Position[], within = 0.03): { highs: Position[]; lows: Position[] } {
  const s = securities(ps);
  return {
    highs: s.filter((p) => { const r = rangePos(p); return r !== null && r >= 1 - within; }),
    lows: s.filter((p) => { const r = rangePos(p); return r !== null && r <= within; }),
  };
}

/**
 * One symbol held over the shown accounts, as the ⤢ tables of the Summary show it (the 52-week table, the Sweeps table):
 * the first row's name, sector and price, shares, value and total gain summed, the total % over the summed cost
 */
export interface Holding { symbol: string; description: string; sector?: string; lastPrice?: number; dayPct?: number; shares: number; value: number; totalGl: number; totalGlPct: number | null }

export function holdingOf(group: readonly Position[]): Holding {
  const p = group[0]!;
  let shares = 0;
  let value = 0;
  let totalGl = 0;
  let cost = 0;
  group.forEach((g) => { shares += g.quantity ?? 0; value += g.currentValue ?? 0; totalGl += g.totalGl ?? 0; cost += g.costBasisTotal ?? 0; });
  return { symbol: p.symbol, description: p.description, sector: p.sector, lastPrice: p.lastPrice, dayPct: p.lastPriceChangePct, shares, value, totalGl, totalGlPct: cost > 0 ? (totalGl / cost) * 100 : null };
}

/**
 * The big 52-week table (owner 2026-11-24: "more info here"): one row per symbol over the shown accounts, shares, value
 * and total gain summed; where the price sits in the range and how far it is from the high and the low, in % and in $
 */
export interface RangeRow extends Holding { low52: number; high52: number; lastPrice: number; pos: number; fromHigh: number; fromLow: number; fromHighUsd: number; fromLowUsd: number }

export function rangeRows(ps: Position[]): RangeRow[] {
  return bySymbol(ps.filter((p) => rangePos(p) !== null)).map((g) => {
    const p = g[0]!;
    return { ...holdingOf(g), low52: p.low52!, high52: p.high52!, lastPrice: p.lastPrice!, pos: rangePos(p)!, ...range52Pct(p)!, fromHighUsd: range52Usd(p)!.fromHigh, fromLowUsd: range52Usd(p)!.fromLow };
  });
}
