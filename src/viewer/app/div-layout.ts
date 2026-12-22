/// <reference lib="esnext" />
import type { Holding } from './div-analytics';
import { pairKeeps, type Pair } from './pair';

// The Dividends analytics page's own rules (owner 2026-12-21): which cards the page draws and in what order, and which
// holdings the diversification donut counts. Pure: ui/DivAnalytics.tsx only draws what these say

export type CardId = 'divan-yield' | 'divan-dividends' | 'divan-quality' | 'divan-future' | 'divan-received' | 'divan-growth' | 'divan-holdings' | 'divan-diversification';

/** the cards top to bottom, two to a row: Dividend quality a row of its own under Yield and Dividends, Future payments and Dividends received side by side, Average annual growth only when it has data (a card of its own row, below them), Yield by holding and the diversification always the last two */
export function cardOrder(hasGrowth: boolean): CardId[] {
  return ['divan-yield', 'divan-dividends', 'divan-quality', 'divan-future', 'divan-received', ...(hasGrowth ? (['divan-growth'] as const) : []), 'divan-holdings', 'divan-diversification'];
}

/** the holdings of the picked Funds and Stocks pills; both on or both off keeps every holding */
export const holdingsOfKind = (hs: readonly Holding[], kind: Pair<'fund', 'stock'>): Holding[] => hs.filter((h) => pairKeeps(kind, h.kind));
