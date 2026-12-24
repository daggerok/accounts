/// <reference lib="esnext" />
import { dayNumber } from '../../shared/dates';
import type { Account } from '../../shared/model';
import { longByDates, lotsMatch, positionKey, type RealizedAccount, type RealizedLot, type RealizedPosition, type RealizedStore, type Term } from '../../shared/realized';
import { shelterOf, type Shelter } from '../../shared/tax';
import type { TaxSummary } from '../../shared/tax-summary';
import { scaleRange, type ScalePeriod } from './tax-periods';

// What the Realized gains card of the Taxes page and its ⤢ table show (plan closed-positions, owner 2026-12-18): the
// positions closed in a tax year or a period with their lots (shared/realized.ts), per account with tax a short-term and a long-term
// gain, per sheltered account (Roth and the other retirement ones) one number. The numbers are Fidelity's, never
// recomputed; the dates only flag a lot whose term Fidelity counts differently. Pure: the components only draw this

export type LotsState = 'read' | 'pending' | 'off' | 'none'; // none: Fidelity gives no lots; off: the lots do not add up
export interface LotRow { acquired: string; sold: string; quantity: number; cost: number; proceeds: number; costPerShare: number | null; proceedsPerShare: number | null; gain: number; term: Term | null; days: number | null; termOff: boolean }
export interface RealizedRow { key: string; account: Account; shelter: Shelter | null; symbol: string; description: string; sold: string | null; quantity: number | null; cost: number | null; proceeds: number | null; shortTerm: number | null; longTerm: number | null; total: number | null; lots: LotRow[]; lotsState: LotsState }
export interface TaxableLine { account: Account; shortTerm: number | null; longTerm: number | null; total: number; washShort: number | null; washLong: number | null }
export interface ShelteredLine { account: Account; shelter: Shelter; total: number }
export interface TermCheck { holds: boolean; ours: { shortTerm: number; longTerm: number }; fidelity: { shortTerm: number; longTerm: number } }
export interface RealizedView {
  year: string; period: ScalePeriod; from: string; to: string; // from '': All
  state: 'no-store' | 'not-read' | 'empty' | 'rows';
  taxable: { lines: TaxableLine[]; shortTerm: number; longTerm: number; total: number; wash: number };
  sheltered: { lines: ShelteredLine[]; total: number };
  rows: RealizedRow[]; check: TermCheck | null; termOff: number; pending: number; lotsOff: number;
  undated: number; // positions with no lots, so no sold date: only YTD and All count them
}

const sum = (xs: readonly (number | null)[]): number => xs.reduce<number>((s, x) => s + (x ?? 0), 0);
const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.005;

export const lotRow = (l: RealizedLot, shelter: Shelter | null): LotRow => {
  const dates = shelter === null ? longByDates(l.acquired, l.sold) : null;
  return {
    acquired: l.acquired, sold: l.sold, quantity: l.quantity, cost: l.cost, proceeds: l.proceeds,
    costPerShare: l.quantity ? l.cost / l.quantity : null, proceedsPerShare: l.quantity ? l.proceeds / l.quantity : null,
    gain: l.gain, term: shelter === null ? l.term : null,
    days: Number.isFinite(dayNumber(l.sold) - dayNumber(l.acquired)) ? dayNumber(l.sold) - dayNumber(l.acquired) : null,
    termOff: dates !== null && dates !== (l.term === 'long'),
  };
};

const lotsStateOf = (p: RealizedPosition): LotsState => (p.noLots ? 'none' : !p.lots || !p.lots.length ? 'pending' : lotsMatch(p, p.lots) ? 'read' : 'off');
const newest = (lots: readonly RealizedLot[]): string | null => lots.reduce<string | null>((m, l) => (m === null || l.sold > m ? l.sold : m), null);
const byTerm = (lots: readonly RealizedLot[], term: Term): number | null => {
  const of = lots.filter((l) => l.term === term);
  return of.length ? sum(of.map((l) => l.gain)) : null;
};

/** one stored position as a row of the whole year: Fidelity's numbers, the lots as they are */
function yearRow(year: string, account: Account, shelter: Shelter | null, p: RealizedPosition): RealizedRow {
  const lots = p.lots ?? [];
  const both = p.shortTerm === null && p.longTerm === null;
  return {
    key: `${year}|${account.number}|${positionKey(p)}`, account, shelter, symbol: p.symbol, description: p.description,
    sold: newest(lots), quantity: lots.length ? sum(lots.map((l) => l.quantity)) : null,
    cost: p.cost, proceeds: p.proceeds,
    shortTerm: shelter === null ? p.shortTerm : null, longTerm: shelter === null ? p.longTerm : null,
    total: shelter === null ? p.total : p.total ?? (both ? null : sum([p.shortTerm, p.longTerm])),
    lots: lots.map((l) => lotRow(l, shelter)), lotsState: lotsStateOf(p),
  };
}

/** one stored position as a row of a period: only the lots sold inside it, their sums; null when it has none */
function periodRow(year: string, account: Account, shelter: Shelter | null, p: RealizedPosition, from: string, to: string): RealizedRow | null {
  const lots = (p.lots ?? []).filter((l) => l.sold >= from && l.sold <= to);
  if (!lots.length) return null;
  return {
    key: `${year}|${account.number}|${positionKey(p)}`, account, shelter, symbol: p.symbol, description: p.description,
    sold: newest(lots), quantity: sum(lots.map((l) => l.quantity)), cost: sum(lots.map((l) => l.cost)), proceeds: sum(lots.map((l) => l.proceeds)),
    shortTerm: shelter === null ? byTerm(lots, 'short') : null, longTerm: shelter === null ? byTerm(lots, 'long') : null,
    total: sum(lots.map((l) => l.gain)),
    lots: lots.map((l) => lotRow(l, shelter)), lotsState: lotsStateOf(p),
  };
}

/** the first day the closed positions are read from without a gap: January 1 of the earliest year in a row back from `year`; null when `year` itself is not read */
export function realizedFirst(store: RealizedStore | null, accounts: readonly Account[], year: string): string | null {
  const has = (y: string): boolean => accounts.some((a) => !!store?.years[y]?.[a.number]);
  if (!has(year)) return null;
  let y = Number(year);
  while (has(String(y - 1))) y -= 1;
  return `${y}-01-01`;
}

/** a sum that stays null while no part of it is known */
const sumOrNull = (xs: readonly (number | null)[]): number | null => (xs.some((x) => x !== null) ? sum(xs) : null);

/**
 * The card and the table over the accounts shown. YTD: Fidelity's totals of the tax year `year`, with the wash sales and
 * the check against its tax summary; All: the same totals of every year read up to `year`; any other period: the lots by
 * the day sold, which may reach into the years before. One line per account, whatever the years
 */
export function realizedView(store: RealizedStore | null, accounts: readonly Account[], year: string, period: ScalePeriod, today: string, summary?: TaxSummary): RealizedView {
  const { from, to } = scaleRange(period, year, today);
  const whole = period === 'YTD' || period === 'All'; // whole years: Fidelity's own totals
  const none = (state: RealizedView['state']): RealizedView => ({
    year, period, from, to, state, taxable: { lines: [], shortTerm: 0, longTerm: 0, total: 0, wash: 0 }, sheltered: { lines: [], total: 0 },
    rows: [], check: null, termOff: 0, pending: 0, lotsOff: 0, undated: 0,
  });
  if (!store) return none('no-store');
  const years = period === 'YTD' ? [year] : Object.keys(store.years).filter((y) => y <= year && y >= from.slice(0, 4)).sort();
  const shown = accounts.filter((a) => years.some((y) => !!store.years[y]?.[a.number]));
  if (!shown.length) return none('not-read');
  const rows: RealizedRow[] = [];
  const taxableLines: TaxableLine[] = [];
  const shelteredLines: ShelteredLine[] = [];
  let pending = 0;
  let undated = 0;
  shown.forEach((account) => {
    const stored = years.flatMap((y): Array<{ y: string; a: RealizedAccount }> => { const a = store.years[y]?.[account.number]; return a ? [{ y, a }] : []; });
    const shelter = shelterOf(account);
    const mine: RealizedRow[] = [];
    stored.forEach(({ y, a }) => a.positions.forEach((p) => {
      const lots = lotsStateOf(p);
      if (lots === 'pending') pending += 1;
      if (lots === 'none' && !whole) undated += 1;
      const r = whole ? yearRow(y, account, shelter, p) : periodRow(y, account, shelter, p, from, to);
      if (r) mine.push(r);
    }));
    rows.push(...mine);
    if (!whole && !mine.length) return;
    const parts: ReadonlyArray<{ shortTerm: number | null; longTerm: number | null; total: number | null }> = whole ? stored.map(({ a }) => ({ shortTerm: a.shortTerm, longTerm: a.longTerm, total: a.total ?? sum([a.shortTerm, a.longTerm]) })) : mine;
    const total = sum(parts.map((x) => x.total));
    if (shelter !== null) { shelteredLines.push({ account, shelter, total }); return; }
    taxableLines.push({
      account, shortTerm: sumOrNull(parts.map((x) => x.shortTerm)), longTerm: sumOrNull(parts.map((x) => x.longTerm)), total,
      washShort: whole ? sumOrNull(stored.map(({ a }) => a.washShort)) : null, washLong: whole ? sumOrNull(stored.map(({ a }) => a.washLong)) : null,
    });
  });
  rows.sort((x, y) => (x.sold === y.sold ? 0 : x.sold === null ? 1 : y.sold === null ? -1 : x.sold < y.sold ? 1 : -1) || (x.symbol < y.symbol ? -1 : x.symbol > y.symbol ? 1 : 0));

  let check: TermCheck | null = null;
  const ytd = summary?.years[year];
  if (period === 'YTD' && ytd) {
    const both = taxableLines.filter((l) => !!ytd[l.account.number]);
    if (both.length) {
      const ours = { shortTerm: sum(both.map((l) => l.shortTerm)), longTerm: sum(both.map((l) => l.longTerm)) };
      const fidelity = { shortTerm: sum(both.map((l) => ytd[l.account.number]!.shortTerm)), longTerm: sum(both.map((l) => ytd[l.account.number]!.longTerm)) };
      check = { holds: near(ours.shortTerm, fidelity.shortTerm) && near(ours.longTerm, fidelity.longTerm), ours, fidelity };
    }
  }
  const taxRows = rows.filter((r) => r.shelter === null);
  return {
    year, period, from, to, state: rows.length ? 'rows' : 'empty',
    taxable: {
      lines: taxableLines, shortTerm: sum(taxableLines.map((l) => l.shortTerm)), longTerm: sum(taxableLines.map((l) => l.longTerm)), total: sum(taxableLines.map((l) => l.total)),
      wash: sum(taxableLines.map((l) => Math.abs(l.washShort ?? 0) + Math.abs(l.washLong ?? 0))),
    },
    sheltered: { lines: shelteredLines, total: sum(shelteredLines.map((l) => l.total)) },
    rows, check,
    termOff: taxRows.reduce((n, r) => n + r.lots.filter((l) => l.termOff).length, 0),
    pending, lotsOff: rows.filter((r) => r.lotsState === 'off').length, undated,
  };
}

/** the sums under the filters of the ⤢ table: the rows it shows, taxable and sheltered apart */
export function realizedTotals(rows: readonly RealizedRow[]): { taxable: { cost: number; proceeds: number; shortTerm: number; longTerm: number; total: number; count: number }; sheltered: { cost: number; proceeds: number; total: number; count: number } } {
  const tax = rows.filter((r) => r.shelter === null);
  const free = rows.filter((r) => r.shelter !== null);
  return {
    taxable: { cost: sum(tax.map((r) => r.cost)), proceeds: sum(tax.map((r) => r.proceeds)), shortTerm: sum(tax.map((r) => r.shortTerm)), longTerm: sum(tax.map((r) => r.longTerm)), total: sum(tax.map((r) => r.total)), count: tax.length },
    sheltered: { cost: sum(free.map((r) => r.cost)), proceeds: sum(free.map((r) => r.proceeds)), total: sum(free.map((r) => r.total)), count: free.length },
  };
}
