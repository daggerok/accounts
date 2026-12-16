/// <reference lib="esnext" />
// Price structure on the last three candles of a timeframe (plan composable-screener, step 3): uptrend, downtrend and steady
// consolidation. Pure; candles are [start, low, high, close] by daily closes (shared/price-candles.ts), oldest first, the third one is the open period
import type { RuleState } from './filter-tree';
import type { Candle, SymbolCandles } from './price-candles';

export type Three = [Candle, Candle, Candle] | null;      // null when the entry or any of the three candles is missing

export function threeOf(entry: SymbolCandles | null | undefined, tf: 'W' | 'M' | 'Q' | 'Y'): Three {
  const c = entry ? entry[tf] : null;
  if (!c || !c[0] || !c[1] || !c[2]) return null;
  return [c[0], c[1], c[2]];
}

const low = (c: Candle): number => c[1];
const high = (c: Candle): number => c[2];

/** match when each candle has a higher high and a higher low than the one before; null -> missing */
export function isUptrend(c: Three): RuleState {
  if (!c) return 'missing';
  const [a, b, d] = c;
  return high(b) > high(a) && high(d) > high(b) && low(b) > low(a) && low(d) > low(b) ? 'match' : 'fail';
}

/** match when each candle has a lower high and a lower low than the one before */
export function isDowntrend(c: Three): RuleState {
  if (!c) return 'missing';
  const [a, b, d] = c;
  return high(b) < high(a) && high(d) < high(b) && low(b) < low(a) && low(d) < low(b) ? 'match' : 'fail';
}

/** match when no low falls under the one before by more than `maxLowDropPct` and the whole range is at most `maxRangePct` wide */
export function isSteady(c: Three, maxLowDropPct: number, maxRangePct: number): RuleState {
  if (!c) return 'missing';
  const [a, b, d] = c;
  const keep = 1 - maxLowDropPct / 100;
  const lo = Math.min(low(a), low(b), low(d));
  const hi = Math.max(high(a), high(b), high(d));
  return low(b) >= low(a) * keep && low(d) >= low(b) * keep && (hi - lo) / lo * 100 <= maxRangePct ? 'match' : 'fail';
}
