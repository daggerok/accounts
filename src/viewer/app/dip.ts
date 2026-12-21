/// <reference lib="esnext" />
import { barsOf, type SymbolCloses } from '../../shared/closes';
import type { Position } from '../../shared/model';
import { bySymbol, securities } from './derive';

// The Find the Dip page (owner 2026-12-21, after Snowball): which held securities stand below their moving average of
// the daily close, and by how much. The rules, pure. The closes are the ones the app already keeps for every ticker of
// the transactions (shared/closes.ts, the sheet tab fidelity_price_closes): a window with fewer closes than it needs gives no
// average, never a shorter one

export const DIP_WINDOWS = [10, 50, 100, 200] as const;
export type DipWindow = (typeof DIP_WINDOWS)[number];
/** the bars show this many securities, the most below their average first */
export const DIP_BARS_MAX = 20;
const round4 = (x: number): number => Math.round(x * 1e4) / 1e4;
const hundredth = (x: number): number => Math.round(x * 100) / 100;

/** the simple average of the last `window` closes; null when the series holds fewer */
export function smaOf(c: SymbolCloses | undefined, window: number): number | null {
  if (!c || c.closes.length < window || window < 1) return null;
  const last = c.closes.slice(c.closes.length - window);
  return round4(last.reduce((s, x) => s + x, 0) / window);
}

/** the price against its average, in percent (two decimals); null without a price or an average above 0 */
export function vsSma(price: number | undefined | null, sma: number | null): number | null {
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0 || sma === null || !(sma > 0)) return null;
  return hundredth((price / sma - 1) * 100);
}

export interface DipRow {
  symbol: string;
  description: string;
  /** the first position of the symbol, for the ticker button */
  p: Position;
  price: number | undefined;
  /** the current value in the shown accounts, 0 when none */
  value: number;
  sma: Record<DipWindow, number | null>;
  vs: Record<DipWindow, number | null>;
}

/**
 * One row per held security (by symbol across the accounts). The price is the last price of the position; the averages
 * come from `seriesOf(symbol)` (undefined: no stored closes, or ones that are not trusted)
 */
export function dipRows(ps: readonly Position[], seriesOf: (symbol: string) => SymbolCloses | undefined): DipRow[] {
  return bySymbol(securities([...ps])).map((g) => {
    const first = g[0]!;
    const price = g.find((p) => typeof p.lastPrice === 'number' && p.lastPrice > 0)?.lastPrice;
    const c = seriesOf(first.symbol);
    const sma = Object.fromEntries(DIP_WINDOWS.map((w) => [w, smaOf(c, w)])) as Record<DipWindow, number | null>;
    const vs = Object.fromEntries(DIP_WINDOWS.map((w) => [w, vsSma(price, sma[w])])) as Record<DipWindow, number | null>;
    return { symbol: first.symbol, description: first.description, p: first, price, value: g.reduce((s, p) => s + (p.currentValue ?? 0), 0), sma, vs };
  }).sort((a, b) => (a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : 0));
}

/** "Hide no allocation": a security with no value in the shown accounts (a closed or zero line) is left out */
export const withAllocation = (rows: readonly DipRow[], hide: boolean): DipRow[] => (hide ? rows.filter((r) => r.value > 0) : rows.slice());

/** the bars of a window: securities that have its average, the lowest against it first, at most DIP_BARS_MAX */
export function dipBars(rows: readonly DipRow[], window: DipWindow): Array<DipRow & { pct: number }> {
  return rows.flatMap((r) => { const pct = r.vs[window]; return pct === null ? [] : [{ ...r, pct }]; })
    .sort((a, b) => a.pct - b.pct || (a.symbol < b.symbol ? -1 : 1)).slice(0, DIP_BARS_MAX);
}

/** the last day a stored series ends on, for the page's note; '' when none */
export const closesEnd = (c: SymbolCloses | undefined): string => (c ? barsOf(c).at(-1)?.date ?? '' : '');
