/// <reference lib="esnext" />
import { closeSymbol, type SymbolCloses } from '../../shared/closes';
import { addDays } from '../../shared/dates';
import type { Account } from '../../shared/model';
import type { RealizedStore } from '../../shared/realized';
import { closedView } from './closed-trader';
import { trPeriodOf, type MapPeriod } from './growth-map';
import type { DayRange } from './growth';
import { trBaseDay } from './total-return';

// Display sold of the Holdings performance card (owner 2026-12-22): the securities sold in full, from the closed positions
// Fidelity gives with their lots (shared/realized.ts), the same rows as the Closed page. The result of a lot is its whole
// gain from the buy to the sale, booked on the day of the sale. A security still held is left out: it has its own tile.
// Pure: ui/SoldHoldings.tsx draws it

export interface SoldRow { key: string; name: string; description: string; cost: number; proceeds: number; gain: number; pct: number | null; sold: string }
/** `years`: the tax years read; `pending`: closed positions of the span whose lots are not read, so they are in no row */
export interface SoldView { rows: SoldRow[]; years: string[]; pending: number }

/** the days of the sales a period of the map takes: All from the first tax year read, Today the day itself. `index`: the
 * stored closes of SPY, the trading days of 2D and 3D */
export function soldRange(period: MapPeriod, today: string, years: readonly string[], index?: SymbolCloses): DayRange {
  if (period === 'today') return { from: today, to: today };
  const tr = trPeriodOf(period);
  if (tr && tr !== 'All') return { from: addDays(trBaseDay(tr, today, index), 1), to: today };
  return { from: years.length ? `${years.slice().sort()[0]}-01-01` : today, to: today };
}

/** the tax years with one of the accounts read, oldest first */
export const soldYears = (store: RealizedStore | null, accounts: readonly Account[]): string[] =>
  (store ? Object.keys(store.years).filter((y) => accounts.some((a) => !!store.years[y]![a.number])).sort() : []);

/** one row a security sold in full by the accounts within the period, the last sold first; `held`: the symbols they still hold */
export function soldHoldings(store: RealizedStore | null, accounts: readonly Account[], held: readonly string[], period: MapPeriod, today: string, index?: SymbolCloses): SoldView {
  const years = soldYears(store, accounts);
  const range = soldRange(period, today, years, index);
  const view = closedView(store, accounts, range.from, range.to);
  const have = new Set(held.map(closeSymbol));
  const by = new Map<string, SoldRow>();
  view.rows.forEach((r) => {
    const symbol = closeSymbol(r.symbol);
    if (symbol && have.has(symbol)) return;
    const key = symbol || r.description;
    const last = r.lots.reduce((d, l) => (l.sold > d ? l.sold : d), '');
    const at = by.get(key) ?? { key, name: key, description: symbol ? r.description : '', cost: 0, proceeds: 0, gain: 0, pct: null, sold: '' };
    at.cost += r.cost;
    at.proceeds += r.proceeds;
    at.gain += r.total;
    if (last > at.sold) at.sold = last;
    by.set(key, at);
  });
  const rows = Array.from(by.values(), (r) => ({ ...r, pct: r.cost > 0 ? (r.gain / r.cost) * 100 : null }));
  rows.sort((a, b) => (a.sold === b.sold ? (a.key < b.key ? -1 : 1) : a.sold < b.sold ? 1 : -1));
  return { rows, years, pending: view.pending };
}
