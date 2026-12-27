/// <reference lib="esnext" />
// The dividend columns of Positions the app works out (owner 2026-12-22: Adjusted CB, FD Yield, YoC, AVG DGR, Min DGR).
// Pure. A number that rests on something not known is undefined, never guessed
import type { AnnualDps, Position } from '../../shared/model';
import { perYear } from '../../shared/typed-columns';
import { regularAmount } from './dividends';

const known = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

/** the dollars a share pays in a year if it goes on as now: the latest payment times the payments a year */
export function forwardDividend(p: Pick<Position, 'dividendAmount' | 'nextRegular' | 'paymentFrequency'>): number | undefined {
  const times = perYear(p.paymentFrequency ?? '');
  const amount = regularAmount(p);
  return known(amount) && Number.isFinite(times) ? amount * times : undefined;
}
const over = (top: number | undefined, bottom: number | undefined): number | undefined => (known(top) && known(bottom) && bottom > 0 ? (top / bottom) * 100 : undefined);
/** forward dividend yield, in percent of the last price */
export const fdYield = (p: Pick<Position, 'dividendAmount' | 'nextRegular' | 'paymentFrequency' | 'lastPrice'>): number | undefined => over(forwardDividend(p), p.lastPrice);
/** yield on cost: the same dividend in percent of what a share cost on average */
export const yieldOnCost = (p: Pick<Position, 'dividendAmount' | 'nextRegular' | 'paymentFrequency' | 'costBasisPerShare'>): number | undefined => over(forwardDividend(p), p.costBasisPerShare);
/** the yield on cost of several positions: their forward dividends over the cost of the ones whose cost is known; a position with no dividend counts as 0 */
export function yieldOnCostTotal(ps: readonly Position[]): number | undefined {
  const costed = ps.filter((p) => known(p.costBasisPerShare) && p.costBasisPerShare > 0 && known(p.quantity));
  return over(costed.reduce((s, p) => s + (forwardDividend(p) ?? 0) * p.quantity!, 0), costed.reduce((s, p) => s + p.costBasisPerShare! * p.quantity!, 0));
}

/**
 * Adjusted cost basis: the cost basis less the dividends the transactions show since the first buy of the shares held now
 * (the All cell of app/total-return.ts, which exists only when the rows add up to the shares held). A reinvested dividend
 * is in Fidelity's cost basis as a purchase, so taking it off leaves the money put in from outside. Undefined when the
 * history does not reach the first buy or the cost of a part of a merged line is not known
 */
export function adjustedCost(p: Position): number | undefined {
  const got = p.tr?.All?.dividends;
  const cost = p.costBasisTotal;
  if (!known(got) || !known(cost) || !(cost > 0)) return undefined;
  const parts = (p as { accounts?: string[] }).accounts?.length ?? 1;
  // merged: the cost of a share comes from the accounts whose cost is known, so times all the shares it misses the sum
  if (parts > 1 && !(known(p.costBasisPerShare) && known(p.quantity) && Math.abs(p.costBasisPerShare * p.quantity - cost) <= cost * 0.001)) return undefined;
  return Math.round((cost - got) * 100) / 100;
}

/** the years of growth behind AVG DGR 5Y and Min DGR 5Y */
export const DGR_YEARS = 5;
export interface Growth { avg: number; min: number; /** the calendar year of the lowest growth */ minYear: number; from: number; to: number }
/**
 * The mean and the lowest growth of the yearly dividend per share over the last 5 full calendar years, in percent. The year of
 * the data's last day is not over, so it never counts. Five growths need six years with a payment, and one more before
 * them: the first year of a payer may be a part of a year and would show a growth that never was. Null without them
 */
export function dividendGrowth(d: AnnualDps | undefined): Growth | null {
  const last = Number((d?.asOf ?? '').slice(0, 4)) - 1;
  if (!d || !(last > 0)) return null;
  const of = new Map(d.years);
  const from = last - DGR_YEARS;
  for (let y = from - 1; y <= last; y += 1) if (!((of.get(y) ?? 0) > 0)) return null;
  const growths = Array.from({ length: DGR_YEARS }, (_, i) => { const year = from + 1 + i; return { year, pct: (of.get(year)! / of.get(year - 1)! - 1) * 100 }; });
  const low = growths.reduce((a, b) => (b.pct < a.pct ? b : a));
  return { avg: growths.reduce((s, g) => s + g.pct, 0) / DGR_YEARS, min: low.pct, minYear: low.year, from: from + 1, to: last };
}
