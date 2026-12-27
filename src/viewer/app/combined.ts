/// <reference lib="esnext" />
// The numbers of the Combined Summary of Fidelity and the 401k (the scope tree plan, owner 2026-12-03: "mathematically
// everything should be correct"; Fable's picks taken by the owner: Combined first and remembered, the three new combined
// cards kept, the 401k its own sector slice). Each source is worked out the way its own page works it out, then the
// dollars are summed from cents and every percent is worked out again from the summed dollars (app/combine.ts). Pure:
// ui/CombinedSummary.tsx only draws what this gives
import { adpFlows, adpIn, adpSeries, type AdpStore } from '../../shared/adp/mykplan';
import { combine, periodSlice, withZeroStart, type Period, type Point } from '../../shared/history';
import type { Account, Dataset } from '../../shared/model';
import { perfOf } from '../../shared/performance';
import { shelterOf, type Shelter } from '../../shared/tax';
import type { TxnStore } from '../../shared/transactions';
import { combinedTotals, incomeReceived, type CombinedTotals, type IncomeReceived, type PnlColumn } from './combine';
import type { IncomeTax } from './income-tax';
import { flowsRead } from './growth';
import type { CloseOf } from './invested';
import { estimateFacts, fidelityFacts, fidelityFlows, paidIn, type Flow } from './pnl';
import type { SummaryView } from './prefs';
import { periodChange, sumUsd, type Series } from './series';

/** what a Summary draws under the scope: one source as on its own page, or both, separate or combined */
type SummaryMode = 'none' | 'fidelity' | 'k401' | 'separate' | 'combined';
export function summaryMode(have: { fidelity: boolean; k401: boolean }, view: SummaryView): SummaryMode {
  if (have.fidelity && have.k401) return view;
  return have.fidelity ? 'fidelity' : have.k401 ? 'k401' : 'none';
}
/**
 * The parts of the page in their order (the plan: Fidelity first, then ADP 401k; where data can be combined a Combined
 * view, below it what cannot be combined)
 */
type SummarySection = 'fidelity' | 'k401' | 'combined' | 'fidelityOnly' | 'k401Only';
export function summarySections(mode: SummaryMode): SummarySection[] {
  if (mode === 'fidelity' || mode === 'k401') return [mode];
  if (mode === 'separate') return ['fidelity', 'k401'];
  return mode === 'combined' ? ['combined', 'fidelityOnly', 'k401Only'] : [];
}
/** the Combined | Separate switch is there only with both sources: one source alone has nothing to combine */
export const hasSwitch = (mode: SummaryMode): boolean => mode === 'separate' || mode === 'combined';

/**
 * One source's result: the balance, Total return (all-time, the money put in set aside), the dividends and interest of
 * the whole time (`income`; split into `dividends` and `interest` where the source tells them apart), and the money put
 * in = balance - Total return; null where the source does not have it yet
 */
interface SourceReturn { balance: number; total: number | null; pct: number | null; income: number | null; dividends: number | null; interest: number | null; invested: number | null }

/** Fidelity's result of some accounts, the same numbers as its Summary: Fidelity's own investment results, else the estimate from the history */
export function fidelityReturn(ds: Dataset, accounts: readonly Account[], txns: TxnStore | null, today: string, closeOf?: CloseOf): SourceReturn {
  const numbers = accounts.map((a) => a.number);
  const balance = sumUsd(accounts.map((a) => a.balance ?? 0));
  const life = perfOf(ds.performance, numbers, 'LIFE');
  const facts = fidelityFacts(ds.performance, numbers)
    ?? estimateFacts(withZeroStart(combine(ds.history, numbers)), fidelityFlows(ds.history, numbers, txns?.rows ?? [], closeOf), flowsRead(txns, numbers), paidIn(txns, numbers, today));
  return {
    balance, total: facts.total, pct: facts.pct, income: facts.dividends,
    dividends: life ? sumUsd([life.dividends]) : null, interest: life ? sumUsd([life.interest]) : null,
    invested: facts.total === null ? null : sumUsd([balance, -facts.total]),
  };
}

/** the 401k's numbers, the same as ADP Summary's: the balance of the last balance day, the money put in up to it */
interface K401Numbers extends SourceReturn { series: Point[]; flows: Flow[]; asOf: string; bySource: { roth: number; pretax: number; employer: number } }
export function k401Numbers(store: AdpStore): K401Numbers {
  const series = adpSeries(store);
  const read = series.length > 0;
  const balance = read ? series[series.length - 1]!.value : 0;
  const asOf = read ? series[series.length - 1]!.date : store.through;
  const flows = adpFlows(store.rows);
  const invested = sumUsd(flows.filter((f) => f.date <= asOf).map((f) => f.net));
  const all = adpIn(store.rows, '0000-01-01', '9999-12-31');
  const total = read ? sumUsd([balance, -invested]) : null;
  return {
    balance, total, pct: total !== null && invested > 0 ? (total / invested) * 100 : null, income: all.dividends, dividends: all.dividends, interest: null,
    invested: read ? invested : null, series, flows, asOf, bySource: { roth: all.roth, pretax: all.pretax, employer: all.employer },
  };
}

/**
 * The head of the combined Balance card: null until both sources have a Total return. `incomeKnown`: both sources told
 * their dividends; else Dividends and Growth are not shown (a part left out would pass for the whole)
 */
export function combinedHead(f: SourceReturn & { today: number }, k: SourceReturn): (CombinedTotals & { incomeKnown: boolean }) | null {
  if (f.invested === null || k.invested === null) return null;
  const totals = combinedTotals([
    { balance: f.balance, invested: f.invested, dividends: f.income ?? 0, today: f.today },
    { balance: k.balance, invested: k.invested, dividends: k.income ?? 0, today: null },
  ]);
  return { ...totals, incomeKnown: f.income !== null && k.income !== null };
}

/**
 * The P&L of a period on the combined Balance card: All = the Total return of the head (so the line and the fact agree);
 * any other period from its first day on the combined line, worked out per source (periodChange) and then summed, the
 * percent the Modified Dietz way over the summed dollars. Those periods need the money in and out: without the
 * transactions (`read` false) there is no number (app/pnl.ts periodPnl says so)
 */
export function mixExact(list: readonly Series[], merged: readonly Point[], all: { change: number; pct: number | null } | null, read = true) {
  return (p: Period): { change: number; pct: number | null } | null => {
    if (p === 'All') return all;
    if (!read) return null;
    const from = periodSlice(merged.slice(), p)[0]?.date;
    if (!from) return null;
    const c = periodChange(list, from);
    return { change: c.gain, pct: c.gainPct };
  };
}

/** a row's share of the summed balances, from the summed cents */
export function shares<T extends { balance: number }>(rows: readonly T[]): { rows: Array<T & { pct: number | null }>; total: number } {
  const total = sumUsd(rows.map((r) => r.balance));
  return { rows: rows.map((r) => ({ ...r, pct: total > 0 ? (r.balance / total) * 100 : null })), total };
}

/** the Fidelity accounts by how they are taxed: taxable, Roth (tax-free later), other retirement (taxed when taken out) */
const SHELTER_COLUMNS = ['taxable', 'free', 'deferred'] as const;
type ShelterColumn = (typeof SHELTER_COLUMNS)[number];
const columnOf = (s: Shelter | null): ShelterColumn => (s === null ? 'taxable' : s);
export function byShelter(accounts: readonly Account[]): Array<{ id: ShelterColumn; accounts: Account[] }> {
  return SHELTER_COLUMNS.map((id) => ({ id, accounts: accounts.filter((a) => columnOf(shelterOf(a)) === id) })).filter((g) => g.accounts.length > 0);
}

/**
 * The columns of Profit and loss by kind. A Fidelity column: interest and dividends as Fidelity's results tell them
 * (else the dividends and interest together), unrealized = Σ the accounts' total gain or loss of the positions held,
 * realized and other = the column's Total return less those (its exact remainder, so the column adds up to the Total
 * return). The 401k: its dividends and earnings, and the rest of its growth as unrealized (mykplan does not tell
 * realized apart). Null while a column has no Total return yet
 */
export function pnlColumns(groups: ReadonlyArray<{ id: string; accounts: readonly Account[]; ret: SourceReturn }>, k: SourceReturn | null): PnlColumn[] | null {
  const cols: PnlColumn[] = [];
  for (let i = 0; i < groups.length; i++) {
    const { id, accounts, ret } = groups[i]!;
    if (ret.total === null || ret.invested === null) return null;
    const unrealized = sumUsd(accounts.map((a) => a.totalGl ?? 0));
    const split = ret.interest !== null && ret.dividends !== null;
    const interest = split ? ret.interest! : 0;
    // no dividends known yet (no results, no transactions history): "--", they are in the rest of the column
    const dividends = split ? ret.dividends! : ret.income;
    const kinds: PnlColumn['kinds'] = { unrealized, realized: sumUsd([ret.total, -interest, -(dividends ?? 0), -unrealized]) };
    if (dividends !== null) kinds.dividends = dividends;
    if (split) kinds.interest = interest;
    cols.push({ id, kinds, invested: ret.invested });
  }
  if (k) {
    if (k.total === null || k.invested === null) return null;
    const earnings = k.income ?? 0;
    cols.push({ id: 'k401', kinds: { earnings, unrealized: sumUsd([k.total, -earnings]) }, invested: k.invested });
  }
  return cols;
}

/** income received in a window: Fidelity's by how it is taxed, and the 401k's dividends and earnings of the same window; null without Fidelity's history */
export function incomeOf(tax: IncomeTax | null, k401: number): IncomeReceived | null {
  if (!tax) return null;
  return incomeReceived([
    { shelter: null, interest: tax.interest, ordinary: tax.ordinary, qualified: tax.qualified, unmarked: tax.unmarked },
    { shelter: 'free', interest: 0, ordinary: tax.free, qualified: 0 },
    { shelter: 'deferred', interest: 0, ordinary: tax.deferred, qualified: 0 },
  ], k401);
}

/** two sums of dollars are the same to the cent: the ✓ lines of the cards */
export const sameUsd = (a: number, b: number): boolean => Math.round(a * 100) === Math.round(b * 100);
/** percents of slices add up to 100 (each a share of the same summed dollars; the float rest is far under a hundredth) */
export const whole = (pcts: readonly number[]): boolean => Math.abs(pcts.reduce((s, x) => s + x, 0) - 100) < 0.01;
