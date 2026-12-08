/// <reference lib="esnext" />
// What the owner picked on a balance chart (plan accounts-candles-plan, owner 2026-12-07): Line or Candles, the candle
// interval and Return or Balance. Kept inside `accounts.prefs` under `balanceChart`, keyed by the page's period pref, so
// Fidelity Summary, ADP Summary and the Combined Summary each keep their own (owner 2026-11-30: "do not store same values
// for completly different pages"). The chart window of a zoom is not saved

/** the pref that holds a page's period, and so names the page: Fidelity Summary, ADP Summary, Combined */
export type PeriodPref = 'period' | 'adpPeriod' | 'mixPeriod';
export const PERIOD_PREFS: readonly PeriodPref[] = ['period', 'adpPeriod', 'mixPeriod'];

export type ChartView = 'line' | 'candles';
/**
 * The intervals the owner can pick, the pills of ui/ChartControls.tsx. No D (owner 2026-12-07: "why we have D if we have
 * no data for D?"): Fidelity and the 401k keep one close a day, a D candle would be that close alone
 */
export type CandleInterval = 'W' | 'M' | 'Q' | 'Y';
export const PICK_INTERVALS: readonly CandleInterval[] = ['W', 'M', 'Q', 'Y'];
/** Return = a unit price from 100 with the money in and out taken out; Balance = the raw dollars */
export type CandleMode = 'return' | 'balance';
export interface ChartPick { view: ChartView; interval: CandleInterval; mode: CandleMode }
export type BalanceCharts = Partial<Record<PeriodPref, ChartPick>>;

/**
 * Line by default and Return for the candles; W for Fidelity (a close every day), Q for the 401k and the Combined page
 * (the 401k has month ends until its daily table is filled, so W and M are not honest there yet)
 */
export const PICK_DEFAULTS: Readonly<Record<PeriodPref, ChartPick>> = {
  period: { view: 'line', interval: 'W', mode: 'return' },
  adpPeriod: { view: 'line', interval: 'Q', mode: 'return' },
  mixPeriod: { view: 'line', interval: 'Q', mode: 'return' },
};

/** a saved pick, each part checked on its own: a broken part takes the page's default, the rest is kept */
export function asChartPick(v: unknown, of: PeriodPref): ChartPick {
  const d = PICK_DEFAULTS[of];
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  return {
    view: o.view === 'candles' || o.view === 'line' ? o.view : d.view,
    interval: (PICK_INTERVALS as readonly unknown[]).indexOf(o.interval) >= 0 ? (o.interval as CandleInterval) : d.interval,
    mode: o.mode === 'balance' || o.mode === 'return' ? o.mode : d.mode,
  };
}

/** the saved picks of every page; unknown pages are dropped, a page never picked stays out (it takes its defaults) */
export function asBalanceCharts(v: unknown): BalanceCharts {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const out: BalanceCharts = {};
  PERIOD_PREFS.forEach((of) => { if (o[of] !== undefined) out[of] = asChartPick(o[of], of); });
  return out;
}

/** the pick of a page: saved, else its defaults */
export const pickOf = (saved: BalanceCharts, of: PeriodPref): ChartPick => saved[of] ?? PICK_DEFAULTS[of];

/** the picks with one page's pick changed; the other pages keep theirs */
export const withPick = (saved: BalanceCharts, of: PeriodPref, change: Partial<ChartPick>): BalanceCharts => ({ ...saved, [of]: { ...pickOf(saved, of), ...change } });
