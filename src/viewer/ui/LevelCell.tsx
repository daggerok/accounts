/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import { athPct, levelPct, type Timeframe } from '../../shared/price-candles';
import { candleToday } from '../app/price-candles';
import { athTitle, levelTitle } from './LevelHints';
import { DASH, signedPct } from '../app/format';

/**
 * A candle level cell of Positions (`PWL %` ... `PYH %`, owner 2026-12-07): the last price against the previous candle's
 * lowest or highest daily close, minus = under it now, in plain text (a level is a fact, not a profit or a loss); the
 * dollar level, the candle's dates and the source in the tooltip, a partial listing candle marked there. No level: "--" with
 * the reason. Its own component, so the tooltip words are made only for the cells drawn
 */
export function LevelCell({ p, tf, side }: { p: Position; tf: Timeframe; side: 'L' | 'H' }) {
  const l = levelPct(p.candles, tf, side, p.lastPrice, candleToday());
  return <span title={levelTitle(p, tf, side, l)} data-level={l.partial ? 'partial' : undefined}>{l.value === null ? DASH : signedPct(l.value)}</span>;
}

/** the ATH % cell: how far under the all-time high by closes, never above 0 */
export function AthCell({ p }: { p: Position }) {
  const l = athPct(p.candles, p.lastPrice, candleToday());
  return <span title={athTitle(p, l)}>{l.value === null ? DASH : signedPct(l.value)}</span>;
}
