/// <reference lib="esnext" />
// The P&L lines under a balance and the facts beside it, one rule for Fidelity Summary and ADP Summary (owner 2026-11-30:
// "no needs to see a balance change Fidelity", "on Fidelity we must see Today, YTD, 1Y, Selected P&Ls", "rename Total
// gain/loss like Total return because it will includes all dividends and growth and losses"): a P&L sets the money put in
// or taken out aside (shared/history.ts periodGain), Total return is the all-time P&L, Dividends what was paid in, Growth
// the rest of it
import { periodGain, type History, type Period, type Point } from '../../shared/history';
import { incomeReceived, type Txn, type TxnStore } from '../../shared/transactions';
import { perfChange, perfOf, type Performance, type PerfPeriod } from '../../shared/performance';

export type Flow = { date: string; net: number };

/**
 * The period lines under the balance, the longest first: All, YTD and the chosen one, each once (owner 2026-12-09:
 * "lets add All", the lines read All, YTD, 7M, then Today under them; 2026-12-08: "here we no needed 1Y"). `available`:
 * the periods the series has, shortest first (periodsFor); one it does not cover is left out
 */
export function headPeriods(chosen: Period, available: readonly Period[]): Period[] {
  const wanted = (['All', 'YTD', chosen] as Period[]).filter((p, i, all) => all.indexOf(p) === i && available.indexOf(p) >= 0);
  return wanted.sort((a, b) => available.indexOf(b) - available.indexOf(a));
}

/**
 * Money in or out, not a result: an electronic funds transfer (X2/DP), a transfer of cash between accounts (X1/OC TFR),
 * an IRA contribution for this year or the last (IA/OC CYC, PYC; seen on the owner's IRAs 2026-11-30, missed at first:
 * "these numbers are logically incorrect")
 */
export const isFlow = (t: Pick<Txn, 'cat' | 'sub' | 'mnemonic' | 'cancelled'>): boolean =>
  !t.cancelled && ((t.cat === 'X2' && t.sub === 'DP') || (t.cat === 'X1' && t.sub === 'OC' && t.mnemonic === 'TFR')
    || (t.cat === 'IA' && t.sub === 'OC' && (t.mnemonic === 'CYC' || t.mnemonic === 'PYC')));

/**
 * Shares moved in or out with no cash (ZZ/BY or ZZ/SL TFR, "TRANSFERRED FROM ..." from another broker): the row carries
 * no dollars, so their value is the day's balance change less the cash flows of that day (the market's move of that one
 * day stays in it). Seen 2026-11-30: one account got shares worth about $31k this way three days after its first value
 */
export const isShareTransfer = (t: Pick<Txn, 'cat' | 'sub' | 'mnemonic' | 'cancelled' | 'net' | 'qty'>): boolean =>
  !t.cancelled && t.cat === 'ZZ' && (t.sub === 'BY' || t.sub === 'SL') && t.mnemonic === 'TFR' && t.net === 0 && t.qty !== 0;

/**
 * The money that came into or left the shown Fidelity accounts: each account's first daily value is its opening (the
 * balance it started with, put in from outside), then its deposits and transfers after that day. A transfer between two
 * shown accounts cancels out; an account shown alone counts it as money in or out
 */
export function fidelityFlows(history: History | undefined, accounts: readonly string[], rows: readonly Txn[]): Flow[] {
  const out: Flow[] = [];
  accounts.forEach((n) => {
    const h = history?.[n];
    const p = h?.[0];
    if (!h || !p) return;
    out.push({ date: p.date, net: p.value });
    const mine = rows.filter((t) => t.account === n && t.date > p.date);
    const cash = mine.filter(isFlow);
    cash.forEach((t) => out.push({ date: t.date, net: t.net }));
    // each day shares came in or went out: the balance change of that day less its cash flows
    Array.from(new Set(mine.filter(isShareTransfer).map((t) => t.date))).sort().forEach((day) => {
      const i = h.findIndex((q) => q.date >= day);
      if (i <= 0) return;
      const prev = h[i - 1]!;
      const at = h[i]!;
      const moved = cash.filter((t) => t.date > prev.date && t.date <= at.date).reduce((s, t) => s + t.net, 0);
      out.push({ date: at.date, net: Math.round((at.value - prev.value - moved) * 100) / 100 });
    });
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

/** the P&L of a period: the site's own when it has one (`exact`), else the estimate from the history. The estimate sets
 * the money in and out aside, so without the transactions of every shown account (`read` false, app/growth.ts flowsRead)
 * a deposit would count as gain: it gives no number. Null when the series is too short for the period */
export type PeriodPnl = { change: number; pct: number | null; own: boolean } | { missing: 'transactions' };
export function periodPnl(series: Point[], flows: readonly Flow[], period: Period, exact: ((p: Period) => { change: number; pct: number | null } | null) | undefined, read: boolean): PeriodPnl | null {
  const own = exact?.(period) ?? null;
  if (own) return { change: own.change, pct: own.pct, own: true };
  const est = periodGain(series, flows, period);
  if (!est) return null;
  return read ? { change: est.change, pct: est.pct, own: false } : { missing: 'transactions' };
}

/** the facts of the whole time estimated from the history, for where Fidelity's own results are not read: the same rule,
 * no Total return and no Growth without the transactions */
export function estimateFacts(series: Point[], flows: readonly Flow[], read: boolean, dividends: number | null): ReturnType<typeof returnFacts> {
  const all = periodPnl(series, flows, 'All', undefined, read);
  return returnFacts(all && !('missing' in all) ? all : null, dividends);
}

// our periods that Fidelity's investment results have (All = its life of the accounts)
const FIDELITY_PERIOD: Partial<Record<Period, PerfPeriod>> = { '1M': '1M', '3M': '3M', YTD: 'YTD', '1Y': '1Y', '3Y': '3Y', '5Y': '5Y', '10Y': '10Y', All: 'LIFE' };
/**
 * Fidelity's own P&L of a period for the shown accounts, when it has that period (owner 2026-12-01: "go ahead with
 * fidelity performance P&L"); null for the others, which keep the estimate from the history (periodGain)
 */
export const fidelityPnl = (perf: Performance | undefined, accounts: readonly string[]) => (p: Period): { change: number; pct: number | null } | null => {
  const fp = FIDELITY_PERIOD[p];
  return fp ? perfChange(perfOf(perf, accounts, fp)) : null;
};
/** the facts from Fidelity's life of the accounts: Total return, Dividends (dividends and interest), Growth; null without it */
export function fidelityFacts(perf: Performance | undefined, accounts: readonly string[]): ReturnType<typeof returnFacts> | null {
  const life = perfOf(perf, accounts, 'LIFE');
  return life ? returnFacts(perfChange(life), Math.round((life.dividends + life.interest) * 100) / 100) : null;
}
