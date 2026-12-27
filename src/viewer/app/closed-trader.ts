/// <reference lib="esnext" />
import { addDays } from '../../shared/dates';
import { closeSymbol } from '../../shared/closes';
import type { Account, Position } from '../../shared/model';
import { positionKey, type RealizedLot, type RealizedStore } from '../../shared/realized';
import { averagePrice, fillPrice, type Fills } from './fill-price';
import { siteDate } from './format';
import { lotRow, type LotRow } from './realized-view';

// What the Closed page shows, shaped like Fidelity Trader+ "Closed Positions" (owner 2026-12-19: "like screen X"): a
// timeframe (Today, Last business day, This month, Last 31 days, YTD, the previous five calendar years, a custom range), one
// row per account and symbol with the lots sold inside the timeframe, totals under the rows, a lots table per row that
// sorts by the date sold or acquired, and a CSV of the rows. The numbers are the sums of the lots of the realized store
// (shared/realized.ts); a position without lots has no sold dates, so it is in no row and no total (`left`): the page and
// the CSV say how many there are. Pure, no DOM

export type ClosedFrame = string; // 'today' | 'lastBusinessDay' | 'month' | 'last31' | 'ytd' | 'custom' | 'year:YYYY'
export const DEFAULT_FRAME: ClosedFrame = 'ytd';
export const FIXED_FRAMES = ['today', 'lastBusinessDay', 'month', 'last31', 'ytd'] as const;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** a saved frame; anything unknown reads as the default (YTD) */
export const asClosedFrame = (v: unknown): ClosedFrame =>
  typeof v === 'string' && ((FIXED_FRAMES as readonly string[]).includes(v) || v === 'custom' || /^year:\d{4}$/.test(v)) ? v : DEFAULT_FRAME;
/** a saved custom date, or '' */
export const asClosedDate = (v: unknown): string => (typeof v === 'string' && ISO.test(v) ? v : '');

/** the five calendar years before the one of `today`, the newest first (Trader+ lists them under YTD) */
export const previousYears = (today: string): string[] => Array.from({ length: 5 }, (_, i) => String(Number(today.slice(0, 4)) - 1 - i));

/** the last weekday before `today` (holidays are not known here) */
export function lastBusinessDay(today: string): string {
  let d = addDays(today, -1);
  while ([0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) d = addDays(d, -1);
  return d;
}

/** the first and the last day of a frame; a custom one with a missing or reversed end reads as one day or is put right */
export function frameRange(frame: ClosedFrame, today: string, from = '', to = ''): { from: string; to: string } {
  if (frame === 'today') return { from: today, to: today };
  if (frame === 'lastBusinessDay') { const d = lastBusinessDay(today); return { from: d, to: d }; }
  if (frame === 'month') return { from: `${today.slice(0, 7)}-01`, to: today };
  if (frame === 'last31') return { from: addDays(today, -30), to: today };
  if (frame.startsWith('year:')) { const y = frame.slice(5); return { from: `${y}-01-01`, to: `${y}-12-31` }; }
  if (frame === 'custom') {
    const a = ISO.test(from) ? from : `${today.slice(0, 4)}-01-01`;
    const b = ISO.test(to) ? to : today;
    return a <= b ? { from: a, to: b } : { from: b, to: a };
  }
  return { from: `${today.slice(0, 4)}-01-01`, to: today };
}

/** a lot with the price it was sold at (app/fill-price.ts); null when the history has no sale for it */
export type ClosedLot = LotRow & { fillPrice: number | null };
export interface ClosedRow {
  key: string; account: Account; symbol: string; description: string;
  quantity: number; cost: number; proceeds: number; shortTerm: number; longTerm: number; total: number;
  /** the total gain in percent of the cost; null without a cost */ totalPercent: number | null;
  avgCost: number | null; avgProceeds: number | null; /** the ticker's price now, null when no shown or hidden account holds it (withLast) */ last?: number | null; /** the fill prices of the lots, weighted by the shares; null while a lot has none */ fillPrice: number | null; lots: ClosedLot[];
}
/** a closed position of the tax years of the range that is in no row; `noLots`: Fidelity gives none, else they are not read yet */
export interface LeftOut { key: string; account: Account; symbol: string; description: string; noLots: boolean }
export interface ClosedView { rows: ClosedRow[]; left: LeftOut[]; from: string; to: string }
export interface ClosedTotals { cost: number; proceeds: number; shortTerm: number; longTerm: number; total: number; /** of all the rows together, never a mean of their percents */ totalPercent: number | null }

const sum = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);
export const gainPercent = (gain: number, cost: number): number | null => (cost > 0 ? (gain / cost) * 100 : null);

/**
 * The price of every held ticker, from Positions (owner 2026-12-27: the Last column of Closed): a ticker no account holds
 * any share of has none. Several accounts hold it: the price of the latest read
 */
export function lastPrices(positions: ReadonlyArray<Position>): Map<string, number> {
  const out = new Map<string, { price: number; at: string }>();
  positions.forEach((p) => {
    if (p.kind === 'pending' || !p.quantity || typeof p.lastPrice !== 'number' || !Number.isFinite(p.lastPrice)) return;
    const symbol = closeSymbol(p.symbol);
    const at = p.asOf ?? '';
    const known = out.get(symbol);
    if (!known || at > known.at) out.set(symbol, { price: p.lastPrice, at });
  });
  return new Map(Array.from(out, ([symbol, v]) => [symbol, v.price]));
}
export const withLast = (rows: readonly ClosedRow[], positions: ReadonlyArray<Position>): ClosedRow[] => {
  const prices = lastPrices(positions);
  return rows.map((r) => ({ ...r, last: prices.get(closeSymbol(r.symbol)) ?? null }));
};

/** one row per account and symbol with the lots sold from `from` to `to` (every stored year the range touches) */
const NO_FILLS: Fills = new Map();
export function closedView(store: RealizedStore | null, accounts: readonly Account[], from: string, to: string, fills: Fills = NO_FILLS): ClosedView {
  const out: ClosedView = { rows: [], left: [], from, to };
  if (!store) return out;
  const wanted = new Map<string, Account>(accounts.map((a) => [a.number, a]));
  const found = new Map<string, { account: Account; symbol: string; description: string; lots: RealizedLot[] }>();
  const left = new Map<string, LeftOut>();
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y += 1) {
    Object.entries(store.years[String(y)] ?? {}).forEach(([number, stored]) => {
      const account = wanted.get(number);
      if (!account) return;
      stored.positions.forEach((p) => {
        const key = `${number}|${positionKey(p)}`;
        if (!p.lots?.length) {
          // the same position in two years: still to read wins, a read can bring it in
          left.set(key, { key, account, symbol: p.symbol, description: p.description, noLots: !!p.noLots && (left.get(key)?.noLots ?? true) });
          return;
        }
        const inside = p.lots.filter((l) => l.sold >= from && l.sold <= to);
        if (!inside.length) return;
        const at = found.get(key) ?? { account, symbol: p.symbol, description: p.description, lots: [] };
        at.lots.push(...inside);
        found.set(key, at);
      });
    });
  }
  out.left = Array.from(left.values());
  found.forEach((f, key) => {
    const quantity = sum(f.lots.map((l) => l.quantity));
    const cost = sum(f.lots.map((l) => l.cost));
    const proceeds = sum(f.lots.map((l) => l.proceeds));
    const total = sum(f.lots.map((l) => l.gain));
    const lots = f.lots.map((l): ClosedLot => ({ ...lotRow(l, null), fillPrice: fillPrice(fills, f.account.number, f.symbol, l) }));
    const filled = lots.flatMap((l) => (l.fillPrice === null ? [] : [{ shares: l.quantity, price: l.fillPrice }]));
    out.rows.push({
      key, account: f.account, symbol: f.symbol, description: f.description, quantity, cost, proceeds,
      shortTerm: sum(f.lots.filter((l) => l.term === 'short').map((l) => l.gain)), longTerm: sum(f.lots.filter((l) => l.term === 'long').map((l) => l.gain)),
      total, totalPercent: gainPercent(total, cost), avgCost: quantity ? cost / quantity : null, avgProceeds: quantity ? proceeds / quantity : null,
      fillPrice: filled.length === lots.length ? averagePrice(filled) : null, lots,
    });
  });
  // the order Trader+ gives: the account first as the accounts are listed, then the symbol
  const order = new Map(accounts.map((a, i) => [a.number, i]));
  out.rows.sort((a, b) => (order.get(a.account.number)! - order.get(b.account.number)!) || (a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : 0));
  return out;
}

/** the Totals row: the rows given (after the search) */
export const closedTotals = (rows: readonly ClosedRow[]): ClosedTotals => {
  const cost = sum(rows.map((r) => r.cost));
  const total = sum(rows.map((r) => r.total));
  return {
    cost, proceeds: sum(rows.map((r) => r.proceeds)),
    shortTerm: sum(rows.map((r) => r.shortTerm)), longTerm: sum(rows.map((r) => r.longTerm)), total, totalPercent: gainPercent(total, cost),
  };
};

/** the positions left out, by the reason: a read can bring in `pending`, never `noLots` */
export const leftByReason = (left: readonly LeftOut[]): { pending: LeftOut[]; noLots: LeftOut[] } => ({ pending: left.filter((l) => !l.noLots), noLots: left.filter((l) => l.noLots) });
/** their tickers, each once; the description where there is no ticker */
export const leftNames = (left: readonly LeftOut[]): string => Array.from(new Set(left.map((l) => l.symbol || l.description))).join(', ');

/** the rows whose symbol, description or account contains every word of `query` */
export function searchClosed<T extends Pick<LeftOut, 'symbol' | 'description' | 'account'>>(rows: readonly T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return rows.slice();
  return rows.filter((r) => { const hay = `${r.symbol} ${r.description} ${r.account.name} ${r.account.number.slice(-4)}`.toLowerCase(); return words.every((w) => hay.includes(w)); });
}

export type LotSort = { by: 'sold' | 'acquired'; dir: 1 | -1 };
export const DEFAULT_LOT_SORT: LotSort = { by: 'sold', dir: -1 };
/** the lots by the date sold or acquired (the other date breaks a tie), a new array */
export function sortLots<T extends LotRow>(lots: readonly T[], s: LotSort): T[] {
  const other = s.by === 'sold' ? 'acquired' : 'sold';
  return lots.slice().sort((a, b) => (a[s.by] === b[s.by] ? (a[other] < b[other] ? -1 : a[other] > b[other] ? 1 : 0) * s.dir : a[s.by] < b[s.by] ? -s.dir : s.dir));
}

const cell = (v: string | number | null): string => (v === null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const two = (n: number | null): string | number => (n === null ? '' : Math.round(n * 100) / 100);
const four = (n: number | null): string | number => (n === null ? '' : Math.round(n * 10000) / 10000);
/** the file of the export: the columns of the table, one line a row, the Totals line, then a line for each reason positions are not in it */
export function closedCsv(rows: readonly ClosedRow[], left: readonly LeftOut[] = []): string {
  const head = ['Symbol', 'Description', 'Quantity', 'Cost', 'Proceeds', 'Short-term G/L', 'Long-term G/L', 'Total G/L', 'Total G/L %', 'Avg Cost', 'Avg Proceeds', 'Fill Price', 'Account'];
  const lines = rows.map((r) => [r.symbol, r.description, Math.round(r.quantity * 1000) / 1000, two(r.cost), two(r.proceeds), two(r.shortTerm), two(r.longTerm), two(r.total), two(r.totalPercent), two(r.avgCost), two(r.avgProceeds), four(r.fillPrice), `${r.account.name} *${r.account.number.slice(-4)}`]);
  const t = closedTotals(rows);
  lines.push(['Totals', '', '', two(t.cost), two(t.proceeds), two(t.shortTerm), two(t.longTerm), two(t.total), two(t.totalPercent), '', '', '', '']);
  const { pending, noLots } = leftByReason(left);
  ([['lots not read yet', pending], ['Fidelity gives no lots', noLots]] as const).forEach(([why, of]) => {
    if (of.length) lines.push([`Not in the totals: ${of.length}`, `${why}: ${leftNames(of)}`, '', '', '', '', '', '', '', '', '', '', '']);
  });
  return [head, ...lines].map((l) => l.map(cell).join(',')).join('\n') + '\n';
}
export const closedFile = (frame: ClosedFrame, today: string): string => `accounts-closed-${frame.replace(':', '-')}-${today}.csv`;

/** "2026-05-06" -> "May-6-2026": the lots table of Trader+ writes the day without a leading zero */
export const lotDate = (iso: string): string => siteDate(iso).replace(/-0(\d)-/, '-$1-');
