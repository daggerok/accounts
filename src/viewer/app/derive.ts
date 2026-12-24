/// <reference lib="esnext" />
// Numbers the screens show for the chosen scope (all accounts, a group, one account), computed from the dataset only
import type { Account, Dataset, Position } from '../../shared/model';
import { kindOf } from '../../shared/security-kind';

export interface Totals { balance: number; todayGl: number; todayGlPct: number | null; totalGl: number; totalGlPct: number | null; costBasis: number; estAnnualIncome: number; cash: number; pending: number }

export const sum = <T>(xs: T[], f: (x: T) => number | undefined) => xs.reduce((s, x) => s + (f(x) ?? 0), 0);

export function totalsOf(accounts: Account[]): Totals {
  const balance = sum(accounts, (a) => a.balance);
  const todayGl = sum(accounts, (a) => a.todayGl);
  const totalGl = sum(accounts, (a) => a.totalGl);
  const costBasis = sum(accounts, (a) => a.costBasis);
  const start = balance - todayGl;
  return {
    balance, todayGl, totalGl, costBasis,
    todayGlPct: start > 0 ? (todayGl / start) * 100 : null,
    totalGlPct: costBasis > 0 ? (totalGl / costBasis) * 100 : null,
    estAnnualIncome: sum(accounts, (a) => a.estAnnualIncome),
    cash: sum(accounts, (a) => a.cash),
    pending: sum(accounts, (a) => a.pending),
  };
}

export function positionsIn(ds: Dataset, accounts: Account[]): Position[] {
  const set = new Set(accounts.map((a) => a.number));
  return ds.positions.filter((p) => set.has(p.account));
}

export const securities = (ps: Position[]): Position[] => ps.filter((p) => p.kind === 'position');

/**
 * Top and bottom movers of today by % or by $ (owner 2026-11-23: two modes, different tickers by $). One symbol held in
 * several accounts counts once, its dollars summed. The top list goes from the best down; the bottom list ends with the
 * one that lost most, so the worst sits at the very bottom of the card
 */
export function movers(ps: Position[], n = 5, by: 'pct' | 'usd' = 'pct'): { top: Position[]; bottom: Position[] } {
  const bySymbol = new Map<string, Position>();
  securities(ps).forEach((p) => {
    const cur = bySymbol.get(p.symbol);
    if (!cur) bySymbol.set(p.symbol, { ...p });
    else bySymbol.set(p.symbol, { ...cur, todayGl: (cur.todayGl ?? 0) + (p.todayGl ?? 0), currentValue: (cur.currentValue ?? 0) + (p.currentValue ?? 0) });
  });
  const key = (p: Position) => (by === 'usd' ? p.todayGl : p.todayGlPct) ?? 0;
  const list = Array.from(bySymbol.values()).filter((p) => typeof (by === 'usd' ? p.todayGl : p.todayGlPct) === 'number');
  list.sort((a, b) => key(b) - key(a));
  return { top: list.slice(0, n).filter((p) => key(p) > 0), bottom: list.slice(-n).filter((p) => key(p) < 0) };
}

/**
 * Fund or Stock (owner 2026-12-06: "instead of ETFs we want to See Funds, because Funds include all Mutual Funds, ETFs,
 * and other non stocks securities"): a Stock is Equity or a REIT (kindOf), every other security is a Fund. The Funds and
 * Stocks chips and the Activity Security type follow it; the Watchlist keeps kindOf's ETF, Stock, Other
 */
export type SecurityKind = 'fund' | 'stock';

export const securityKind = (p: Position): SecurityKind => (kindOf(p) === 'stock' ? 'stock' : 'fund');

/** the Funds and Stocks chips: 'all' = both ticked, 'none' = both clear (also every security), or one of them */
export type Kind = 'all' | 'none' | SecurityKind;

export const isOne = (kind: Kind): kind is SecurityKind => kind === 'fund' || kind === 'stock';

export const ofKind = (ps: Position[], kind: Kind): Position[] => (isOne(kind) ? ps.filter((p) => securityKind(p) === kind) : ps);

/** how many securities of each kind: what the head card of Positions says next to Funds and Stocks; cash and pending lines are no securities */
export interface KindCounts { all: number; fund: number; stock: number }
export function kindCounts(ps: Position[]): KindCounts {
  const list = securities(ps);
  const stock = list.filter((p) => securityKind(p) === 'stock').length;
  const fund = list.length - stock;
  return { all: fund + stock, fund, stock };
}

/** a saved filter value, anything unknown is both ticked; 'etf', saved before the Funds chip (2026-12-06), is Funds */
export const asKind = (v: unknown): Kind => (v === 'etf' ? 'fund' : v === 'none' || v === 'fund' || v === 'stock' ? v : 'all');

/**
 * `note`: a word of the slice in a column of its own after the name (Tax allocation: Tax-free, Tax-deferred);
 */
export interface Slice { name: string; /** set when the slice is one security: its logo follows the name */ symbol?: string; value: number; pct: number; note?: string; noteTone?: 'free' | 'qualified' | 'ordinary' | 'plain' }

/** the slice a position belongs to: cash is its own slice, a pending line has none (''), the rest by the field */
export const sliceName = (p: Position, by: (p: Position) => string | undefined): string => (p.kind === 'core' ? 'Cash' : p.kind === 'pending' ? '' : by(p) || 'Other');

/** an ETF or a mutual fund by its security type */
export const isFundType = (p: Position): boolean => p.securityType === 'Exchange Traded' || p.securityType === 'Mutual Fund';

/**
 * The name of a position in the Sector cut: its sector; a fund with none (an ETF or a mutual fund) is Funds (owner
 * 2026-12-22: "your others are not others but funds"); anything else with none is left to sliceName's Other
 */
export const sectorName = (p: Position): string | undefined => p.sector || (isFundType(p) ? 'Funds' : undefined);

/** value by a field (sector, security type), largest first; cash is its own slice */
export function allocation(ps: Position[], by: (p: Position) => string | undefined): Slice[] {
  const m = new Map<string, number>();
  ps.forEach((p) => {
    const name = sliceName(p, by);
    if (!name) return;
    m.set(name, (m.get(name) ?? 0) + (p.currentValue ?? 0));
  });
  const total = Array.from(m.values()).reduce((s, v) => s + v, 0);
  const out: Slice[] = [];
  m.forEach((value, name) => out.push({ name, value, pct: total > 0 ? (value / total) * 100 : 0 }));
  return out.sort((a, b) => b.value - a.value);
}

// a need rounded up (to 0.001 share, to a cent), so it is always enough; a margin to the nearest
export const up = (x: number, k: number) => Math.ceil(x * k - 1e-9) / k;

export const near = (x: number, k: number) => Math.round(x * k) / k || 0; // || 0: no "-0"

/** the rows of each symbol, in the order the symbols first come */
export function bySymbol(ps: readonly Position[]): Position[][] {
  const by = new Map<string, Position[]>();
  ps.forEach((p) => { const g = by.get(p.symbol); if (g) g.push(p); else by.set(p.symbol, [p]); });
  return Array.from(by.values());
}

/**
 * The Grand total line at the bottom of the Summary Accounts card (owner 2026-12-08, after Fidelity desktop's My
 * Trading, then "lets use Grand Total on bottom"): the sums of the shown accounts, only when two or more are shown (one
 * account would repeat itself)
 */
export const accountsTotal = (accounts: Account[]): Totals | null => (accounts.length > 1 ? totalsOf(accounts) : null);
