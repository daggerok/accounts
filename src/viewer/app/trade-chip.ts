/// <reference lib="esnext" />
// The chips of a position bought or sold on the last trading day (shared/trades-today.ts) as text: `B +0.5`, `S -0.2`, in the app's own
// number format (app/format.ts). One place for the text, so the cell, its width and the tests read the same words
import { signedQty } from './format';
import { tradeChips, type DayTrade } from '../../shared/trades-today';

/** the text of each chip of a trade, B first */
export const chipTexts = (trade: DayTrade): string[] => tradeChips(trade).map((c) => `${c.side} ${signedQty(c.shares)}`);

// a chip is its text in 10 px bold type plus 8 px of its own padding and the 1 px lines; between chips 4 px
const CHIP_PAD = 10;
const CHIP_GAP = 4;
/** the room the chips of the widest row need beside its ticker; `measure` gives the width of a text in the cell font (the 14 px
 *  the table measures in, 10 px type is about 0.72 of it) */
export function chipRoom(trades: readonly (DayTrade | null)[], measure: (text: string) => number): number {
  let best = 0;
  trades.forEach((t) => {
    if (!t) return;
    const texts = chipTexts(t);
    const w = texts.reduce((sum, x) => sum + Math.ceil(measure(x) * 0.72) + CHIP_PAD, 0) + CHIP_GAP * texts.length;
    if (w > best) best = w;
  });
  return best;
}
