/// <reference lib="esnext" />
// Dividend quality of the portfolio (owner 2026-12-22): three numbers of each paying stock, weighted by its annual dividend
// income. The sources are the ones the app already reads: AVG DGR 5Y from the yearly dividends (app/dps-feed.ts,
// app/dividend-columns.ts), the payout ratio and the years of dividend growth from the Stocks criteria file
// (app/criteria-feed.ts). ETFs and other funds have none, so they are never weighted in; each number says which part of
// the whole annual dividend income it covers. Pure: ui/DividendQuality.tsx only draws
import type { CriteriaState } from './criteria-feed';
import type { Holding } from './div-analytics';
import { dividendGrowth } from './dividend-columns';
import type { DpsState } from './dps-feed';

export const QUALITY_METRICS = ['dgr', 'payout', 'streak'] as const;
export type QualityMetric = (typeof QUALITY_METRICS)[number];
export type QualityFacts = Record<QualityMetric, number | null>;

const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** what the feeds know about one stock; null is no data, never a guess */
export function factsOf(symbol: string, dps: DpsState | null, criteria: CriteriaState | null): QualityFacts {
  const c = criteria?.stocks?.entries[symbol];
  return { dgr: dividendGrowth(dps?.entries[symbol])?.avg ?? null, payout: finite(c?.payoutRatio), streak: finite(c?.dividendStreak) };
}

export interface Weighted { /** the income-weighted mean over the stocks with data, null without any */ value: number | null; /** their part of the whole annual dividend income, 0 to 100 */ coverage: number; /** how many stocks have it */ count: number }
export interface QualityRow { symbol: string; description: string; /** part of the whole annual dividend income, 0 to 100 */ share: number; facts: QualityFacts }
export interface Quality { metrics: Record<QualityMetric, Weighted>; /** the paying stocks, the largest income first */ rows: QualityRow[]; /** the part of the income that is paid by ETFs and other funds, 0 to 100 */ fundShare: number; /** paying holdings of any kind */ holdings: number }

/** `hs`: the paying holdings (app/div-analytics.ts holdings) */
export function dividendQuality(hs: readonly Holding[], facts: (symbol: string) => QualityFacts): Quality {
  const total = hs.reduce((s, h) => s + h.income, 0);
  const share = (income: number): number => (total > 0 ? (income / total) * 100 : 0);
  const stocks = hs.filter((h) => h.kind === 'stock').map((h) => ({ h, f: facts(h.symbol) }));
  const weigh = (m: QualityMetric): Weighted => {
    const have = stocks.filter((x) => x.f[m] !== null);
    const income = have.reduce((s, x) => s + x.h.income, 0);
    return { value: income > 0 ? have.reduce((s, x) => s + x.f[m]! * x.h.income, 0) / income : null, coverage: share(income), count: have.length };
  };
  return {
    metrics: { dgr: weigh('dgr'), payout: weigh('payout'), streak: weigh('streak') },
    rows: stocks.map(({ h, f }) => ({ symbol: h.symbol, description: h.description, share: share(h.income), facts: f })),
    fundShare: share(hs.filter((h) => h.kind !== 'stock').reduce((s, h) => s + h.income, 0)),
    holdings: hs.length,
  };
}
