/// <reference lib="esnext" />
import { dayNumber } from '../../shared/dates';
import type { Account } from '../../shared/model';
import { longByDates, lotsMatch, positionKey, type RealizedAccount, type RealizedLot, type RealizedPosition, type RealizedStore, type Term } from '../../shared/realized';
import { shelterOf, type Shelter } from '../../shared/tax';
import type { TaxSummary } from '../../shared/tax-summary';

// What the Realized gains card of the Taxes page and its ⤢ table show (plan closed-positions, owner 2026-12-18): the
// positions closed in a tax year with their lots (shared/realized.ts), per account with tax a short-term and a long-term
// gain, per sheltered account (Roth and the other retirement ones) one number. The numbers are Fidelity's, never
// recomputed; the dates only flag a lot whose term Fidelity counts differently. Pure: the components only draw this

export type RealizedPeriod = 'year' | 'month' | 'today';
export const REALIZED_PERIODS: readonly RealizedPeriod[] = ['year', 'month', 'today'];
/** a saved period, an unknown value reads as the whole year */
export const asRealizedPeriod = (v: unknown): RealizedPeriod => (REALIZED_PERIODS.find((p) => p === v) ?? 'year');
export type LotsState = 'read' | 'pending' | 'off' | 'none'; // none: Fidelity gives no lots; off: the lots do not add up
export interface LotRow { acquired: string; sold: string; quantity: number; cost: number; proceeds: number; costPerShare: number | null; proceedsPerShare: number | null; gain: number; term: Term | null; days: number | null; termOff: boolean }
export interface RealizedRow { key: string; account: Account; shelter: Shelter | null; symbol: string; description: string; sold: string | null; quantity: number | null; cost: number | null; proceeds: number | null; shortTerm: number | null; longTerm: number | null; total: number | null; lots: LotRow[]; lotsState: LotsState }
export interface TaxableLine { account: Account; shortTerm: number | null; longTerm: number | null; total: number; washShort: number | null; washLong: number | null }
export interface ShelteredLine { account: Account; shelter: Shelter; total: number }
export interface TermCheck { holds: boolean; ours: { shortTerm: number; longTerm: number }; fidelity: { shortTerm: number; longTerm: number } }
export interface RealizedView {
  year: string; period: RealizedPeriod;
  state: 'no-store' | 'not-read' | 'empty' | 'rows';
  taxable: { lines: TaxableLine[]; shortTerm: number; longTerm: number; total: number; wash: number };
  sheltered: { lines: ShelteredLine[]; total: number };
  rows: RealizedRow[]; check: TermCheck | null; termOff: number; pending: number; lotsOff: number;
}

const sum = (xs: readonly (number | null)[]): number => xs.reduce<number>((s, x) => s + (x ?? 0), 0);
const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.005;
const lastDay = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate(); // month 1-12

/** the first and the last day of a period: the year, the month of `today`, or `today` itself */
export function periodRange(period: RealizedPeriod, year: string, today: string): { from: string; to: string } {
  if (period === 'year') return { from: `${year}-01-01`, to: `${year}-12-31` };
  if (period === 'today') return { from: today, to: today };
  const ym = today.slice(0, 7);
  return { from: `${ym}-01`, to: `${ym}-${String(lastDay(Number(today.slice(0, 4)), Number(today.slice(5, 7)))).padStart(2, '0')}` };
}

/** month and today only exist for the current year: the dates of the lots decide them */
export const periodOff = (period: RealizedPeriod, year: string, today: string): boolean => period !== 'year' && year !== today.slice(0, 4);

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

const empty = (year: string, period: RealizedPeriod, state: RealizedView['state']): RealizedView => ({
  year, period, state, taxable: { lines: [], shortTerm: 0, longTerm: 0, total: 0, wash: 0 }, sheltered: { lines: [], total: 0 },
  rows: [], check: null, termOff: 0, pending: 0, lotsOff: 0,
});

/** the card and the table of one tax year over the accounts shown; `period` month and today only inside the current year, else it is the whole year */
export function realizedView(store: RealizedStore | null, accounts: readonly Account[], year: string, period: RealizedPeriod, today: string, summary?: TaxSummary): RealizedView {
  const eff: RealizedPeriod = periodOff(period, year, today) ? 'year' : period;
  if (!store) return empty(year, eff, 'no-store');
  const stored = store.years[year] ?? {};
  const shown = accounts.filter((a) => !!stored[a.number]);
  if (!shown.length) return empty(year, eff, 'not-read');
  const { from, to } = periodRange(eff, year, today);
  const rows: RealizedRow[] = [];
  const taxableLines: TaxableLine[] = [];
  const shelteredLines: ShelteredLine[] = [];
  let pending = 0;
  shown.forEach((account) => {
    const a: RealizedAccount = stored[account.number]!;
    const shelter = shelterOf(account);
    const mine: RealizedRow[] = [];
    a.positions.forEach((p) => {
      if (lotsStateOf(p) === 'pending') pending += 1;
      const r = eff === 'year' ? yearRow(year, account, shelter, p) : periodRow(year, account, shelter, p, from, to);
      if (r) mine.push(r);
    });
    rows.push(...mine);
    if (eff !== 'year' && !mine.length) return;
    if (shelter === null) {
      taxableLines.push(eff === 'year'
        ? { account, shortTerm: a.shortTerm, longTerm: a.longTerm, total: a.total ?? sum([a.shortTerm, a.longTerm]), washShort: a.washShort, washLong: a.washLong }
        : { account, shortTerm: mine.some((r) => r.shortTerm !== null) ? sum(mine.map((r) => r.shortTerm)) : null, longTerm: mine.some((r) => r.longTerm !== null) ? sum(mine.map((r) => r.longTerm)) : null, total: sum(mine.map((r) => r.total)), washShort: null, washLong: null });
    } else {
      shelteredLines.push({ account, shelter, total: eff === 'year' ? a.total ?? sum([a.shortTerm, a.longTerm]) : sum(mine.map((r) => r.total)) });
    }
  });
  rows.sort((x, y) => (x.sold === y.sold ? 0 : x.sold === null ? 1 : y.sold === null ? -1 : x.sold < y.sold ? 1 : -1) || (x.symbol < y.symbol ? -1 : x.symbol > y.symbol ? 1 : 0));

  let check: TermCheck | null = null;
  const ytd = summary?.years[year];
  if (eff === 'year' && ytd) {
    const both = taxableLines.filter((l) => !!ytd[l.account.number]);
    if (both.length) {
      const ours = { shortTerm: sum(both.map((l) => l.shortTerm)), longTerm: sum(both.map((l) => l.longTerm)) };
      const fidelity = { shortTerm: sum(both.map((l) => ytd[l.account.number]!.shortTerm)), longTerm: sum(both.map((l) => ytd[l.account.number]!.longTerm)) };
      check = { holds: near(ours.shortTerm, fidelity.shortTerm) && near(ours.longTerm, fidelity.longTerm), ours, fidelity };
    }
  }
  const taxRows = rows.filter((r) => r.shelter === null);
  return {
    year, period: eff, state: rows.length ? 'rows' : 'empty',
    taxable: {
      lines: taxableLines, shortTerm: sum(taxableLines.map((l) => l.shortTerm)), longTerm: sum(taxableLines.map((l) => l.longTerm)), total: sum(taxableLines.map((l) => l.total)),
      wash: sum(taxableLines.map((l) => Math.abs(l.washShort ?? 0) + Math.abs(l.washLong ?? 0))),
    },
    sheltered: { lines: shelteredLines, total: sum(shelteredLines.map((l) => l.total)) },
    rows, check,
    termOff: taxRows.reduce((n, r) => n + r.lots.filter((l) => l.termOff).length, 0),
    pending, lotsOff: rows.filter((r) => r.lotsState === 'off').length,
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
