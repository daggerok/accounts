/// <reference lib="esnext" />
// The P&L lines under a balance and the facts beside it, one rule for Fidelity Summary and ADP Summary (owner 2026-11-30:
// "no needs to see a balance change Fidelity", "on Fidelity we must see Today, YTD, 1Y, Selected P&Ls", "rename Total
// gain/loss like Total return because it will includes all dividends and growth and losses"): a P&L sets the money put in
// or taken out aside (shared/history.ts periodGain), Total return is the all-time P&L, Dividends what was paid in, Growth
// the rest of it
import type { History, Period } from '../../shared/history';
import { incomeReceived, type Txn, type TxnStore } from '../../shared/transactions';

export type Flow = { date: string; net: number };

// the pair always shown with the chosen period
const PAIR: Period[] = ['YTD', '1Y'];

/**
 * The period lines under the balance (owner 2026-11-30): the chosen one first, then YTD and 1Y; when the chosen one is
 * YTD or 1Y, it and the other of the two, the shorter first. `available`: the periods the series has, shortest first
 * (periodsFor); a year it does not cover is left out
 */
export function headPeriods(chosen: Period, available: readonly Period[]): Period[] {
  const has = (p: Period) => available.indexOf(p) >= 0;
  const pair = PAIR.filter(has).sort((a, b) => available.indexOf(a) - available.indexOf(b));
  if (PAIR.indexOf(chosen) >= 0) return pair.indexOf(chosen) >= 0 ? pair : [chosen].concat(pair);
  return [chosen].concat(pair);
}

/** an electronic funds transfer (X2/DP) or a transfer between accounts (X1/OC TFR): money in or out, not a result */
export const isFlow = (t: Pick<Txn, 'cat' | 'sub' | 'mnemonic' | 'cancelled'>): boolean =>
  !t.cancelled && ((t.cat === 'X2' && t.sub === 'DP') || (t.cat === 'X1' && t.sub === 'OC' && t.mnemonic === 'TFR'));

/**
 * The money that came into or left the shown Fidelity accounts: each account's first daily value is its opening (the
 * balance it started with, put in from outside), then its deposits and transfers after that day. A transfer between two
 * shown accounts cancels out; an account shown alone counts it as money in or out
 */
export function fidelityFlows(history: History | undefined, accounts: readonly string[], rows: readonly Txn[]): Flow[] {
  const out: Flow[] = [];
  const first = new Map<string, string>();
  accounts.forEach((n) => {
    const p = history?.[n]?.[0];
    if (!p) return;
    first.set(n, p.date);
    out.push({ date: p.date, net: p.value });
  });
  rows.forEach((t) => {
    const since = first.get(t.account);
    if (since && t.date > since && isFlow(t)) out.push({ date: t.date, net: t.net });
  });
  return out;
}

/** the facts beside the balance: Total return (all-time P&L), Dividends (paid in), Growth (the rest) */
export function returnFacts(total: { change: number; pct: number | null } | null, dividends: number | null): { total: number | null; pct: number | null; dividends: number | null; growth: number | null } {
  if (!total) return { total: null, pct: null, dividends, growth: null };
  return { total: total.change, pct: total.pct, dividends, growth: dividends === null ? null : Math.round((total.change - dividends) * 100) / 100 };
}

/** the dividends and interest paid into the shown accounts since their history began; null until each one was read */
export function paidIn(store: TxnStore | null, accounts: readonly string[], today: string): number | null {
  if (!store || !accounts.length || accounts.some((n) => !store.synced[n])) return null;
  return incomeReceived(store.rows, new Set(accounts), '', today);
}
