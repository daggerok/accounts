/// <reference lib="esnext" />
import { closeOn, closeSymbol, type SymbolCloses } from '../../shared/closes';
import type { Point } from '../../shared/history';
import { dayGap } from '../../shared/history';
import type { Position } from '../../shared/model';
import { kindOf } from '../../shared/security-kind';
import { bySymbol } from './derive';
import { growthIndex } from './growth';
import type { Flow } from './pnl';

// The Metrics page (owner 2026-12-21, after Snowball): the portfolio's time-weighted return, P/E, beta, Sharpe and Sortino.
// The rules, pure. Every number comes from data the app already has (the daily balance history, the money moved, the
// positions, the stored closes); what the data cannot give is null, never a made-up number

/** trading days of a year, the annualising factor of the ratios (owner's formulas) */
export const TRADING_DAYS = 252;
/** the ratios look back one year */
export const RATIO_DAYS = 365;
/** fewer daily returns than this in the year is "not enough data" (about four fifths of a year of trading days) */
export const MIN_RETURNS = 200;
/** a stretch between two balance points longer than this is not a daily return (a weekend and a holiday fit) */
export const MAX_GAP_DAYS = 5;

const mean = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0) / xs.length;

/** the risk-free rate in percent a year: the SEC yield of the first cash core fund found (SPAXX, written with stars or not); 0 when there is none */
export function riskFreePct(ps: readonly Position[]): number {
  const cash = ps.find((p) => closeSymbol(p.symbol) === 'SPAXX' && typeof p.secYield === 'number' && Number.isFinite(p.secYield));
  return cash?.secYield ?? 0;
}

/** the daily returns of the last year from the growth index (cash flows already out of it): one per pair of neighbouring points at most MAX_GAP_DAYS apart */
export function dailyReturns(index: readonly Point[]): number[] {
  const last = index[index.length - 1];
  if (!last) return [];
  const out: number[] = [];
  for (let i = 1; i < index.length; i += 1) {
    const prev = index[i - 1]!;
    const cur = index[i]!;
    if (dayGap(cur.date, last.date) >= RATIO_DAYS || dayGap(prev.date, cur.date) > MAX_GAP_DAYS || !(prev.value > 0)) continue;
    out.push(cur.value / prev.value - 1);
  }
  return out;
}

/** the daily returns of the portfolio over the last year: the balances less the money moved (growthIndex), then their ratios */
export const portfolioReturns = (points: readonly Point[], flows: readonly Flow[]): number[] => dailyReturns(growthIndex(points, flows));

export interface Ratios { sharpe: number | null; sortino: number | null; days: number }

/**
 * Sharpe = (mean daily excess return * 252) / (std * sqrt(252)); Sortino the same with the downside deviation (the root of
 * the mean of the squared negative excess returns, target 0, over all the days) in place of the std. Excess = the return
 * less the risk-free rate / 252. Under MIN_RETURNS days both are null; a flat std or no down day is null for that ratio
 */
export function ratios(returns: readonly number[], riskFree: number): Ratios {
  const n = returns.length;
  if (n < MIN_RETURNS) return { sharpe: null, sortino: null, days: n };
  const excess = returns.map((r) => r - riskFree / 100 / TRADING_DAYS);
  const m = mean(excess);
  const std = Math.sqrt(excess.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1));
  const down = Math.sqrt(excess.reduce((s, x) => s + (x < 0 ? x * x : 0), 0) / n);
  const per = (dev: number): number | null => (dev > 1e-12 ? (m * TRADING_DAYS) / (dev * Math.sqrt(TRADING_DAYS)) : null);
  return { sharpe: per(std), sortino: per(down), days: n };
}

/** the word of a ratio: our bands at 0, 1, 2 and 3 (the usual rule of thumb, not a standard) */
export const RATIO_BANDS = [0, 1, 2, 3] as const;
export type RatioWord = 'poor' | 'fair' | 'good' | 'veryGood' | 'excellent';
export function ratioWord(v: number): RatioWord {
  return v < RATIO_BANDS[0] ? 'poor' : v < RATIO_BANDS[1] ? 'fair' : v < RATIO_BANDS[2] ? 'good' : v < RATIO_BANDS[3] ? 'veryGood' : 'excellent';
}

export interface Pe { pe: number | null; counted: number; total: number }

/**
 * The P/E of the stocks held, the average of their P/E weighted by value (a symbol across the accounts is one line, its
 * values added). A stock without a positive P/E (no profit, none read) is left out of the average and the count: `counted`
 * of `total` stocks. A stock is Equity or a REIT (kindOf); funds and cash are not stocks
 */
export function portfolioPe(ps: readonly Position[]): Pe {
  const stocks = bySymbol(ps.filter((p) => p.kind === 'position' && kindOf(p) === 'stock'));
  let weighted = 0;
  let weight = 0;
  let counted = 0;
  stocks.forEach((g) => {
    const pe = g.map((p) => p.fields?.pe_ratio).find((x): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0);
    const value = g.reduce((s, p) => s + (p.currentValue ?? 0), 0);
    if (pe === undefined || !(value > 0)) return;
    weighted += pe * value;
    weight += value;
    counted += 1;
  });
  return { pe: weight > 0 ? weighted / weight : null, counted, total: stocks.length };
}

/** the place of `v` on a scale from `min` to `max`, 0..1, kept on the track */
export const scalePos = (v: number, min: number, max: number): number => (max > min ? Math.min(1, Math.max(0, (v - min) / (max - min))) : 0);

/** the price change of an index series from `from` to `to`, in percent; null when its stored closes do not cover both days */
export function indexReturn(series: SymbolCloses | undefined, from: string, to: string): number | null {
  const a = closeOn(series, from);
  const b = closeOn(series, to);
  return a && b && a.close > 0 ? (b.close / a.close - 1) * 100 : null;
}

/** the beta word: under 0.8 calmer than the market, over 1.2 swingier, between about the market's */
export const betaWord = (beta: number): 'low' | 'market' | 'high' => (beta < 0.8 ? 'low' : beta > 1.2 ? 'high' : 'market');
