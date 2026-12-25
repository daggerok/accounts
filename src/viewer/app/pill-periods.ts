/// <reference lib="esnext" />
import { coversPeriod, periodSlice, type Point } from '../../shared/history';
import { t } from './i18n';
import type { TrSpan } from './total-return';

// The period pills of Holdings performance and of the Value, Performance, TWR and XIRR cards (owner 2026-12-24: "same here"):
// one list and its rules, pure; ui/PeriodPills.tsx draws it. D counts trading days, W, M and Y the calendar; 3M is the
// quarter, 4M four months (owner 2026-12-22)
export const PILL_PERIODS = ['today', '2d', '3d', '1w', '2w', '3w', '1m', '2m', '3m', '4m', '6m', '9m', 'ytd', '1y', '2y', '3y', '5y', 'all'] as const;
export type PillPeriod = (typeof PILL_PERIODS)[number];
export const pillName = (p: PillPeriod): string => (p === 'today' ? t('Today') : p === 'ytd' ? t('YTD') : p === 'all' ? t('All') : p.toUpperCase());

const TR_OF: Record<Exclude<PillPeriod, 'today'>, TrSpan> = { '2d': '2D', '3d': '3D', '1w': '1W', '2w': '2W', '3w': '3W', '1m': '1M', '2m': '2M', '3m': '1Q', '4m': '4M', '6m': '6M', '9m': '3Q', ytd: 'YTD', '1y': '1Y', '2y': '2Y', '3y': '3Y', '5y': '5Y', all: 'All' };
/** the total return a pill reads (Position.tr); Today has none */
export const trPeriodOf = (p: PillPeriod): TrSpan | null => (p === 'today' ? null : TR_OF[p]);

// over a series of daily balances Today is the move of its last day
const historyPeriod = (p: PillPeriod): TrSpan | '1D' => trPeriodOf(p) ?? '1D';

/** the day of the balance a period is counted from, the rule of the balance charts (periodSlice); '' without points */
export const periodFrom = (points: Point[], p: PillPeriod): string => (points.length ? periodSlice(points, historyPeriod(p))[0]!.date : '');

/** the pills a balance history can show, as the balance charts (periodsFor): a year period only when the history covers it
 * (coversPeriod), the shorter ones always (a younger series starts at its first point), none without points */
export function coveredPills(points: readonly Point[]): PillPeriod[] {
  if (!points.length) return [];
  const first = points[0]!.date;
  const last = points[points.length - 1]!.date;
  return PILL_PERIODS.filter((p) => coversPeriod(first, last, historyPeriod(p)));
}

/** the period a history card draws: the saved one (`none` when nothing is saved) if its pill is there, else All */
export const shownPill = (covered: readonly PillPeriod[], saved: string | undefined, none: PillPeriod): PillPeriod => covered.find((p) => p === (saved ?? none)) ?? 'all';
