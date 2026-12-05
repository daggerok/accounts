/// <reference lib="esnext" />
// The 401k contribution rates of a year (owner 2026-12-05, option b: "сделаю сразу, сайты не трогаем"): what share of
// the gross pay went in, from data already read. Roth and Pre-tax: the YTD amounts of the newest ADP pay statement of the
// year over its gross wages YTD (one statement, so both are to the same pay date); Employer: the employer's contributions
// of the mykplan history in that year up to the statement's pay date, over the same wages. Dollars are summed from
// cents, each percent comes from the summed dollars. A rate changed during the year shows as the year's average: the
// script reads only the newest statement of a year
import type { AdpTxn } from '../../shared/adp/mykplan';
import type { WorkforceStore } from '../../shared/adp/workforce';

export interface YearRates {
  year: string;
  payDate: string; // the pay date of the statement whose YTD amounts these are
  wages: number; // gross wages YTD, dollars
  roth: number; // dollars, from the pay statement
  pretax: number;
  employer: number; // dollars, from the mykplan history
  rothPct: number; // percent of the wages
  pretaxPct: number;
  employerPct: number;
  /** the mykplan history's Roth of the year up to the same pay date, and whether it differs from ADP's by more than $1 */
  journalRoth: number;
  rothDiffers: boolean;
}

const cents = (dollars: number): number => Math.round(dollars * 100);
/** the paycheck day a contribution belongs to (mykplan lists it); the activity day when it has none */
const dayOf = (r: AdpTxn): string => r.payDate || r.date;
/** a contribution of the employer: every source that is not the employee's own Roth or pre-tax money */
const employers = (r: AdpTxn): boolean => r.source !== 'roth' && r.source !== 'pretax';

/** the mykplan contributions of `year` up to `payDate` (that day included), in cents, picked by `which` */
function journalCents(rows: readonly AdpTxn[], year: string, payDate: string, which: (r: AdpTxn) => boolean): number {
  return rows.reduce((sum, r) => {
    if (r.kind !== 'contribution' || !which(r)) return sum;
    const day = dayOf(r);
    return day.slice(0, 4) === year && day <= payDate ? sum + cents(r.net) : sum;
  }, 0);
}

/** the most a Roth of ADP and the history's Roth to the same day may differ before a note says so */
export const ROTH_CHECK_CENTS = 100;

/**
 * The rates of the current year (by `today`) and of the year before, each only when its pay statement was read with
 * wages above zero; the newest first. Empty: no Workforce pay data, the line is not shown
 */
export function contributionRates(pay: WorkforceStore | null, rows: readonly AdpTxn[], today: string): YearRates[] {
  if (!pay) return [];
  const now = Number(today.slice(0, 4));
  return [String(now), String(now - 1)].flatMap((year) => {
    const y = pay.years.find((p) => p.year === year);
    if (!y || !(y.wages > 0) || !y.readPayDate) return [];
    const wagesC = cents(y.wages);
    const rothC = cents(y.roth401k);
    const pretaxC = cents(y.pretax401k);
    const employerC = journalCents(rows, year, y.readPayDate, employers);
    const journalRothC = journalCents(rows, year, y.readPayDate, (r) => r.source === 'roth');
    const pctOf = (c: number) => (c * 100) / wagesC;
    return [{
      year,
      payDate: y.readPayDate,
      wages: wagesC / 100,
      roth: rothC / 100,
      pretax: pretaxC / 100,
      employer: employerC / 100,
      rothPct: pctOf(rothC),
      pretaxPct: pctOf(pretaxC),
      employerPct: pctOf(employerC),
      journalRoth: journalRothC / 100,
      rothDiffers: Math.abs(rothC - journalRothC) > ROTH_CHECK_CENTS,
    }];
  });
}

/** the parts shown (the money sources not hidden in the navbar) and their total: dollars summed, the percent from them */
export type RatePart = 'roth' | 'pretax' | 'employer';
export function rateTotal(r: YearRates, parts: readonly RatePart[]): { dollars: number; pct: number } {
  const c = parts.reduce((sum, p) => sum + cents(r[p]), 0);
  return { dollars: c / 100, pct: (c * 100) / cents(r.wages) };
}
