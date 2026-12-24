/// <reference lib="esnext" />
import { periodBefore, shortestFirst, type Period } from '../../shared/history';

// The period scale of the Taxes cards (owner 2026-12-24): Realized gains, Income and ADP Workforce pay each look back over
// a period of their own, 1W to All. The periods, their first days and their order are those of the balance chart
// (shared/history.ts); a period ends today, in an earlier tax year on its December 31. Pure: ui/PeriodScale.tsx draws it

export const TAX_SCALE = ['1W', '2W', '3W', 'MTD', '1M', '2M', 'QTD', '1Q', '6M', '3Q', 'YTD', '1Y', '2Y', '3Y', '5Y', 'All'] as const satisfies readonly Period[];
export type ScalePeriod = (typeof TAX_SCALE)[number];

// the Year | Month | Today switch Realized gains had before 2026-12-24; today: the shortest period that contains it
const BEFORE: Record<string, ScalePeriod> = { year: 'YTD', month: 'MTD', today: '1W' };
/** a saved choice; the values of the switch before 2026-12-24 are moved over, anything unknown is YTD */
export const asScalePeriod = (v: unknown): ScalePeriod => TAX_SCALE.find((p) => p === v) ?? (typeof v === 'string' && Object.hasOwn(BEFORE, v) ? BEFORE[v]! : 'YTD');

/** the last day: today in the current year, December 31 in an earlier one */
export const scaleEnd = (year: string, today: string): string => (/^\d{4}$/.test(year) && year < today.slice(0, 4) ? `${year}-12-31` : today);

/** first and last day, both included; from is '' for All */
export function scaleRange(p: ScalePeriod, year: string, today: string): { from: string; to: string } {
  const to = scaleEnd(year, today);
  return { from: periodBefore(p, to), to };
}

/** the 16 periods, shortest first on this day */
export const scaleOrder = (year: string, today: string): ScalePeriod[] => shortestFirst(TAX_SCALE, (p) => scaleRange(p, year, today).from);

/** 1Y to 5Y need data from their first day (no slack: a missing week would lose a sale or a paycheck); `first` null: nothing is known, they are off. Every other period: always true */
export const scaleCovered = (p: ScalePeriod, first: string | null, year: string, today: string): boolean =>
  !/^\dY$/.test(p) || (first !== null && first <= scaleRange(p, year, today).from);

/** the saved choice while it is covered, else All */
export const shownScale = (p: ScalePeriod, first: string | null, year: string, today: string): ScalePeriod => (scaleCovered(p, first, year, today) ? p : 'All');
