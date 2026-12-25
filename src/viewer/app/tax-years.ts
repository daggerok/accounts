/// <reference lib="esnext" />
import { payOfYear, type WorkforceStore } from '../../shared/adp/workforce';
import type { TaxSummary, TaxYtd } from '../../shared/tax-summary';
import { federalWages, payYears } from './pay-taxes';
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
 * Does the pay read cover a past year? A statement carries year-to-date amounts, so its day decides, not how many
 * statements ADP lists (its list may start in the last days of a year): `all` the pay dates fill the year at a pay
 * frequency; `year-end` fewer, but the statement read is of the end of the year, so its amounts are those of the whole
 * year from this employer; `w2` says if ADP's W-2 of the year has the same federal wages. Else the reason it does not
 */
export type PayGap = { kind: 'no-pay' } | { kind: 'ends-early'; day: string } | { kind: 'w2-differs'; day: string };
type PayCover = { kind: 'all' } | { kind: 'year-end'; n: number; day: string; w2: boolean };
// paid at least every two weeks, no pay date can follow one of these days in the year
const YEAR_END = '12-18';
// box 1 has small taxable benefits the statement's wages do not; one missing paycheck of a weekly pay is 1.9% of a year
const W2_SLACK = 0.01;

/** box 1 of the federal W-2s of a year in ADP's list; null without one */
function w2Wages(wf: WorkforceStore, year: string): number | null {
  const own = wf.w2.filter((w) => w.year === year && /^w-?2$/i.test(w.form) && /^(us|usa|federal|united states)$/i.test(w.jurisdiction) && w.amount > 0);
  return own.length ? own.reduce((sum, w) => sum + w.amount, 0) : null;
}

function payCover(wf: WorkforceStore | null, year: string): PayCover | PayGap {
  const pay = payOfYear(wf, year);
  if (!pay) return { kind: 'no-pay' };
  const day = pay.readPayDate;
  const f = day === pay.lastPayDate ? payFrequency(pay.payDates, day) : null;
  if (f && payDatesLeft(f, day) <= 1) return { kind: 'all' };
  if (day < `${year}-${YEAR_END}`) return { kind: 'ends-early', day };
  const w2 = w2Wages(wf!, year);
  if (w2 !== null && Math.abs(federalWages(pay) - w2) > w2 * W2_SLACK) return { kind: 'w2-differs', day };
  return { kind: 'year-end', n: pay.payDates, day, w2: w2 !== null };
}

/** why the wages of a past year are not known; null: they are, or the year still goes on */
export function payGap(wf: WorkforceStore | null, year: string, today: string): PayGap | null {
  if (!pastYear(year, today)) return null;
  const c = payCover(wf, year);
  return c.kind === 'all' || c.kind === 'year-end' ? null : c;
}

/** a past year known from the year-to-date amounts of its year-end statement only: the card says so */
export function yearEndPay(wf: WorkforceStore | null, year: string, today: string): Extract<PayCover, { kind: 'year-end' }> | null {
  const c = pastYear(year, today) ? payCover(wf, year) : null;
  return c?.kind === 'year-end' ? c : null;
}

/** the gap of the cards that need the wages only: gross wages typed in Settings close it */
export const wagesGap = (wf: WorkforceStore | null, s: Pick<HouseholdSettings, 'typed'>, year: string, today: string): PayGap | null =>
  (s.typed.indexOf('grossWages') >= 0 ? null : payGap(wf, year, today));

/** Fidelity answered for these accounts and every box and gain is zero or none */
export const nothingTaxed = (ytds: readonly TaxYtd[]): boolean =>
  ytds.length > 0 && ytds.every((y) => !y.shortTerm && !y.longTerm && Object.keys(y.boxes).every((k) => !y.boxes[k]));
