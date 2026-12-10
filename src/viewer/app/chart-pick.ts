/// <reference lib="esnext" />
// What the owner picked on a balance chart (plan accounts-candles-plan, owner 2026-12-07): Line or Candles, the candle
// interval and Return or Balance. Kept inside `accounts.prefs` under `balanceChart`, keyed by the page's period pref, so
// Fidelity Summary, ADP Summary and the Combined Summary each keep their own (owner 2026-11-30: "do not store same values
// for completly different pages"). The chart window of a zoom is not saved
import { oneOf } from '../../shared/one-of';

/** the pref that holds a page's period, and so names the page: Fidelity Summary, ADP Summary, Combined */
export type PeriodPref = 'period' | 'adpPeriod' | 'mixPeriod';
const PERIOD_PREFS: readonly PeriodPref[] = ['period', 'adpPeriod', 'mixPeriod'];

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
 * Line by default and Return for the candles, W everywhere: the interval is one choice for all three pages (owner
 * 2026-12-10: "we should have same interval selected no matter what we use combined or separate"), so a page never
 * opens on another interval than the page before it
 */
export const PICK_DEFAULTS: Readonly<Record<PeriodPref, ChartPick>> = {
  period: { view: 'line', interval: 'W', mode: 'return' },
  adpPeriod: { view: 'line', interval: 'W', mode: 'return' },
  mixPeriod: { view: 'line', interval: 'W', mode: 'return' },
};

/** a saved pick, each part checked on its own: a broken part takes the page's default, the rest is kept */
export function asChartPick(v: unknown, of: PeriodPref): ChartPick {
  const d = PICK_DEFAULTS[of];
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  return {
    view: o.view === 'candles' || o.view === 'line' ? o.view : d.view,
    interval: oneOf(PICK_INTERVALS, o.interval, d.interval),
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

/** the one interval of every page: the first saved one (Fidelity, Combined, ADP), else W */
const sharedInterval = (saved: BalanceCharts): CandleInterval => PERIOD_PREFS.map((of) => saved[of]?.interval).find((x) => x !== undefined) ?? 'W';

/** the pick of a page: saved, else its defaults; the interval is the shared one */
export const pickOf = (saved: BalanceCharts, of: PeriodPref): ChartPick => ({ ...(saved[of] ?? PICK_DEFAULTS[of]), interval: sharedInterval(saved) });

/** the picks with one page's pick changed; a new interval goes to every page, the rest stays with the page */
export const withPick = (saved: BalanceCharts, of: PeriodPref, change: Partial<ChartPick>): BalanceCharts => {
  const next: BalanceCharts = { ...saved, [of]: { ...pickOf(saved, of), ...change } };
  const interval = change.interval;
  if (interval) PERIOD_PREFS.forEach((o) => { next[o] = { ...pickOf(next, o), interval }; });
  return next;
};
