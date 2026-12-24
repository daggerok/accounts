/// <reference lib="esnext" />
// Six made-up paychecks of 2026 (public repo): five with the same taxable pay, the federal tax raised by $150 twice and by
// $75 once, and a bonus nobody else can be compared with. Their sums are the year
import type { PayStatement, PayYear, WorkforceStore } from '../adp/workforce';

export const paycheck = (day: string, gross: number, pretax401k: number, otherPretax: number, federal: number, nj: number): PayStatement => ({
  payDate: `2026-${day}`, order: 0, gross, pretax401k, otherPretax, taxes: { 'Federal Income Tax': federal, 'NJ State Income Tax': nj },
});
export const SIX: PayStatement[] = [
  paycheck('01-15', 4_000, 400, 100, 500, 150),
  paycheck('01-30', 4_000, 400, 100, 500, 150),
  paycheck('02-13', 4_000, 400, 100, 650, 150),
  paycheck('02-27', 4_000, 400, 100, 650, 150),
  paycheck('03-13', 9_000, 900, 100, 1_900, 400),
  paycheck('03-31', 4_000, 400, 100, 575, 150),
];
export const SIX_YEAR: PayYear = {
  year: '2026', lastPayDate: '2026-03-31', payDates: 6, readPayDate: '2026-03-31', wages: 29_000, federalTax: 4_775, socialSecurityTax: 0, medicareTax: 0, stateTax: 1_150, stateDisabilityTax: 0,
  familyLeaveTax: 0, stateUnemploymentTax: 0, otherTaxes: 0, taxes: { 'Federal Income Tax': 4_775, 'NJ State Income Tax': 1_150 }, pretax401k: 2_900, roth401k: 0, otherPretax: 600, asOf: '2026-04-01T00:00:00.000Z',
};
export const SIX_STORE: WorkforceStore = { version: 1, at: '2026-04-01T00:00:00.000Z', years: [SIX_YEAR], w2: [], statements: SIX };
