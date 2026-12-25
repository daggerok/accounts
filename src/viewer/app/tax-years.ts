/// <reference lib="esnext" />
import { payOfYear, type WorkforceStore } from '../../shared/adp/workforce';
import type { TaxSummary, TaxYtd } from '../../shared/tax-summary';
import { payYears } from './pay-taxes';
import type { HouseholdSettings } from './tax-household';
import { taxYears } from './taxes-page';
import { payDatesLeft, payFrequency } from './total-tax';

// The tax years of the Taxes cards (owner 2026-12-24: "dont we have here info for prev years?", "like since 2023 would be
// good to have", "or depends on adp"): the years of Fidelity's summary and of ADP together. A past year is over: nothing
// of it is carried on, and what is missing for its tax is said instead of counted with a default. Pure

/** the years of Fidelity's tax summary and of the ADP pay statements and W-2s, the newest first */
export const cardYears = (s: TaxSummary | undefined, wf: WorkforceStore | null | undefined): string[] =>
  Array.from(new Set(taxYears(s).concat(payYears(wf)))).sort().reverse();

/** the tax year is over on `today` (YYYY-MM-DD) */
export const pastYear = (year: string, today: string): boolean => /^\d{4}$/.test(year) && year < today.slice(0, 4);

/**
 * Why the wages of a past year are not known: no pay statement of it, or pay dates that neither fill the year at any pay
 * frequency nor come near the count of another year (a start or an end during the year)
 */
export type PayGap = { kind: 'no-pay' } | { kind: 'few-pay'; n: number; usual: number };
// an adjustment statement has a pay date of its own, and a year has 26 or 27 pay dates, 52 or 53
const USUAL_SLACK = 2;
export function payGap(wf: WorkforceStore | null, year: string, today: string): PayGap | null {
  if (!pastYear(year, today)) return null;
  const pay = payOfYear(wf, year);
  if (!pay) return { kind: 'no-pay' };
  const f = payFrequency(pay.payDates, pay.lastPayDate);
  if (f && payDatesLeft(f, pay.lastPayDate) <= 1) return null;
  const usual = Math.max(...wf!.years.map((y) => y.payDates));
  return pay.payDates < usual - USUAL_SLACK ? { kind: 'few-pay', n: pay.payDates, usual } : null;
}

/** the gap of the cards that need the wages only: gross wages typed in Settings close it */
export const wagesGap = (wf: WorkforceStore | null, s: Pick<HouseholdSettings, 'typed'>, year: string, today: string): PayGap | null =>
  (s.typed.indexOf('grossWages') >= 0 ? null : payGap(wf, year, today));

/** Fidelity answered for these accounts and every box and gain is zero or none */
export const nothingTaxed = (ytds: readonly TaxYtd[]): boolean =>
  ytds.length > 0 && ytds.every((y) => !y.shortTerm && !y.longTerm && Object.keys(y.boxes).every((k) => !y.boxes[k]));
