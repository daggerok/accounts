/// <reference lib="esnext" />
// The Sweeps card of the Summary (owner 2026-12-07, plan swing-low-screener): the held symbols whose last closed candle
// swept a level and closed back, in two lists. "Take profit": a high swept and closed back below it (PWH ... PYH, ATH);
// "Buy the dip": a low swept and closed back above it (PWL ... PYL). A symbol with both (an outside week) is in both,
// each with its own chips. One line a symbol over the shown accounts, the strongest first (shared/price-candles.ts
// sweepRank: the highest timeframe, then the count)
import type { Position } from '../../shared/model';
import { isSellChip, sweepRank, sweeps, type Sweep } from '../../shared/price-candles';
import { bySymbol } from './derive';
import { holdingOf, type Holding } from './ranges-view';

/** one symbol of a list: its holding, its chips of that list (strongest first) and the level of the strongest one */
export interface SweepLine extends Holding {
  p: Position; // the first row of the symbol: its candles, for the chip tooltips
  list: Sweep[];
  top: Sweep;
  rank: number;
  /** how far the last price is from the strongest chip's level, in %: under a swept high minus, above a swept low plus */
  fromLevel: number | null;
}
/** both lists, and how many held symbols have candles at all (0: nothing to say yet, not "nothing swept") */
interface SweepLists { sell: SweepLine[]; buy: SweepLine[]; covered: number }

const lineOf = (group: Position[], list: Sweep[]): SweepLine => {
  const h = holdingOf(group);
  const top = list[0]!;
  return { ...h, p: group[0]!, list, top, rank: sweepRank(list), fromLevel: h.lastPrice !== undefined && top.level > 0 ? (h.lastPrice / top.level - 1) * 100 : null };
};
const strongest = (a: SweepLine, b: SweepLine): number => b.rank - a.rank || (a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : 0);

export function sweepLists(ps: readonly Position[], today: string): SweepLists {
  const sell: SweepLine[] = [];
  const buy: SweepLine[] = [];
  let covered = 0;
  bySymbol(ps.filter((p) => p.kind === 'position' && p.candles)).forEach((group) => {
    covered++;
    const all = sweeps(group[0]!.candles, today);
    const high = all.filter((s) => isSellChip(s.chip));
    const low = all.filter((s) => !isSellChip(s.chip));
    if (high.length) sell.push(lineOf(group, high));
    if (low.length) buy.push(lineOf(group, low));
  });
  return { sell: sell.sort(strongest), buy: buy.sort(strongest), covered };
}
