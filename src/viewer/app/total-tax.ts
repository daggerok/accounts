/// <reference lib="esnext" />
import { payOfYear, type PayYear, type WorkforceStore } from '../../shared/adp/workforce';
import { RULES_2026 } from '../../shared/tax-rules-2026';
import type { TaxRules } from '../../shared/tax-rules';
import { otherStateLines } from './pay-taxes';
import { householdFor, type HouseholdSettings } from './tax-household';
import { taxReturns, type InvestmentIncome, type TaxNote } from './taxes';

// The Total Tax Summary (F20, owner 2026-12-03: "and then later we will have Total Tax Summary"; "I have a buffer about
// [amount] but this is exactly info what I want to see on line and constantly updating"): the household's
// whole federal and New Jersey income tax of the year on the wages (Settings -> Taxes, which takes the ADP pay
// statements) and the investments (Fidelity's Tax Info YTD), minus what is already paid (ADP withholding, Fidelity's
// federal withholding, the refundable part of the child tax credit), as "owed" or "refund". Two views: the year so far,
// and the full year with the pay and its withholding carried on at their average per pay date (the investments stay
// YTD). Pure, every line rounded to the cent and the balances worked out from those cents. An estimate, not tax advice

const cents = (x: number): number => Math.round(x * 100);
const usd = (c: number): number => c / 100;

/** how often the pay comes; a year has that many pay dates */
export type PayFrequency = 'weekly' | 'biweekly' | 'semimonthly' | 'monthly';
export const PER_YEAR: Record<PayFrequency, number> = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 };
const FREQUENCIES: readonly PayFrequency[] = ['weekly', 'biweekly', 'semimonthly', 'monthly'];

const ymd = (iso: string): [number, number, number] => [Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), Number(iso.slice(8, 10))];
const DAY_MS = 86_400_000;
/** the day of the year, 1 for January 1 */
export const dayOfYear = (iso: string): number => { const [y, m, d] = ymd(iso); return (Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / DAY_MS + 1; };

/**
 * How many pay dates a year paid this way has by `last`, the newest pay date read: weekly and every two weeks the first
 * pay date falls in the first 7 or 14 days; twice a month one or two in the month of `last`; monthly one a month
 */
export function payCountRange(f: PayFrequency, last: string): [number, number] {
  const [, m] = ymd(last);
  if (f === 'semimonthly') return [2 * (m - 1) + 1, 2 * m];
  if (f === 'monthly') return [m, m];
  const p = f === 'weekly' ? 7 : 14;
  const doy = dayOfYear(last);
  return [Math.max(1, Math.floor((doy - p) / p) + 1), Math.floor((doy - 1) / p) + 1];
}

/**
 * The pay frequency from the pay dates read: the one whose count by the newest pay date fits; then with one more date
 * of room (an adjustment statement has a day of its own; fewer dates than the frequency allows, a start during the
 * year, fit none). Two that fit: last year's count of pay dates decides (52 or 53, 26 or 27, 24, 12); else null, the
 * page then shows no full year (never a guess)
 */
export function payFrequency(count: number, last: string, previousCount: number | null = null): PayFrequency | null {
  for (const room of [0, 1]) {
    const fit = FREQUENCIES.filter((f) => { const [lo, hi] = payCountRange(f, last); return count >= lo && count <= hi + room; });
    if (fit.length === 1) return fit[0]!;
    if (fit.length > 1) {
      const byLastYear = previousCount ? fit.filter((f) => Math.abs(PER_YEAR[f] - previousCount) <= 1) : [];
      return byLastYear.length === 1 ? byLastYear[0]! : null;
    }
  }
  return null;
}

/** the pay dates still to come after `last` until December 31 of its year */
export function payDatesLeft(f: PayFrequency, last: string): number {
  const [y, m, d] = ymd(last);
  const days = (Date.UTC(y, 11, 31) - Date.UTC(y, m - 1, d)) / DAY_MS;
  if (f === 'weekly') return Math.floor(days / 7);
  if (f === 'biweekly') return Math.floor(days / 14);
  // twice a month: a pay date in the first half of a month leaves the second one of that month
  if (f === 'semimonthly') return 2 * (12 - m) + (d < 16 ? 1 : 0);
  return 12 - m;
}

/** a YTD amount carried on to `done + left` pay dates at its average per pay date so far, to the cent */
export const scaleUsd = (ytd: number, done: number, left: number): number => (done > 0 ? Math.round((cents(ytd) * (done + left)) / done) / 100 : ytd);

/**
 * The full year of a pay year: `projected` (carried on), `complete` (the year is over, or its last pay date is read: the
 * full year is the YTD), `unknown` (the pay frequency does not show yet) or `stale` (the amounts are of an earlier
 * statement than the newest pay date); the last two have no full year
 */
type ProjectionKind = 'projected' | 'complete' | 'unknown' | 'stale';
interface Projection { kind: ProjectionKind; frequency: PayFrequency | null; done: number; left: number; pay: PayYear | null }

const SCALED = ['wages', 'pretax401k', 'roth401k', 'otherPretax', 'federalTax', 'socialSecurityTax', 'medicareTax', 'stateTax', 'stateDisabilityTax', 'familyLeaveTax', 'stateUnemploymentTax', 'otherTaxes'] as const;

/**
 * The 401(k) deferrals carried on stay inside the 402(g) limit: the part of the year still to come is cut so that
 * pre-tax + Roth do not pass the limit (or the YTD, when it is already over), both kept in their YTD proportions
 */
function capDeferrals(pay: PayYear, out: PayYear, limit: number): void {
  const ytd = pay.pretax401k + pay.roth401k;
  const scaled = out.pretax401k + out.roth401k;
  const allow = Math.max(limit, ytd);
  if (scaled <= allow) return;
  const k = (allow - ytd) / (scaled - ytd);
  (['pretax401k', 'roth401k'] as const).forEach((f) => { out[f] = Math.round((pay[f] + (out[f] - pay[f]) * k) * 100) / 100; });
}

export function projectPay(pay: PayYear, previous: PayYear | null, today: string, rules: TaxRules = RULES_2026): Projection {
  const done = pay.payDates;
  if (today.slice(0, 4) > pay.year) return { kind: 'complete', frequency: null, done, left: 0, pay };
  if (pay.readPayDate !== pay.lastPayDate) return { kind: 'stale', frequency: null, done, left: 0, pay: null };
  const frequency = payFrequency(done, pay.lastPayDate, previous?.payDates ?? null);
  if (!frequency) return { kind: 'unknown', frequency: null, done, left: 0, pay: null };
  const left = payDatesLeft(frequency, pay.lastPayDate);
  if (left === 0) return { kind: 'complete', frequency, done, left, pay };
  const out: PayYear = { ...pay, payDates: done + left, taxes: {} };
  SCALED.forEach((k) => { out[k] = scaleUsd(pay[k], done, left); });
  capDeferrals(pay, out, rules.federal.electiveDeferralLimit);
  Object.keys(pay.taxes).forEach((name) => { out.taxes[name] = scaleUsd(pay.taxes[name]!, done, left); });
  return { kind: 'projected', frequency, done, left, pay: out };
}

/** what is already paid toward the year's income tax: the ADP withholding and Fidelity's federal withholding, from cents */
interface Withholding { federalAdp: number; federalFidelity: number; federal: number; nj: number }
export function withholding(pay: Pick<PayYear, 'federalTax' | 'stateTax'> | null, fidelityWithheld: number): Withholding {
  const adp = cents(pay?.federalTax ?? 0);
  const fid = cents(fidelityWithheld);
  return { federalAdp: usd(adp), federalFidelity: usd(fid), federal: usd(adp + fid), nj: usd(cents(pay?.stateTax ?? 0)) };
}


/**
 * The federal child tax credit: children x the amount a child, lowered by the step over the phase-out start; the part
 * up to the tax (after the foreign tax credit) lowers it, the rest is refundable up to the refundable amount a child and
 * the rate of the earned income over the floor
 */
export function childCredit(rules: TaxRules, children: number, magi: number, tax: number, earned: number): { credit: number; nonRefundable: number; refundable: number } {
  const c = rules.federal.childCredit;
  if (children <= 0) return { credit: 0, nonRefundable: 0, refundable: 0 };
  const over = Math.max(0, cents(magi) - cents(c.phaseOutFrom));
  const credit = Math.max(0, children * c.perChild - Math.ceil(over / cents(c.phaseOutStep)) * c.phaseOutPerStep);
  const nonRefundable = usd(cents(Math.min(credit, Math.max(0, tax))));
  const refundable = usd(cents(Math.max(0, Math.min(credit - nonRefundable, children * c.refundablePerChild, Math.max(0, earned - c.earnedFloor) * c.earnedRate))));
  return { credit, nonRefundable, refundable };
}

export interface FederalTotal {
  wages: number; // the household's federal wages (like box 1)
  deduction: number;
  tax: number; // on the wages and the investments, before credits
  foreignCredit: number;
  childCredit: number; // the part that lowers the tax
  taxAfterCredits: number;
  withheldAdp: number;
  withheldFidelity: number;
  withheld: number;
  refundableChildCredit: number; // paid like a withholding
  balance: number; // taxAfterCredits - withheld - refundableChildCredit: owed above zero, refund below
}
export interface NjTotal { wages: number; exemptions: number; tax: number; withheld: number; balance: number }
/**
 * `nj` is null when the pay has income tax withheld for another state (`otherStates`: its ADP lines); the balance is then
 * the federal one alone. Only the tax withheld for New Jersey counts toward the New Jersey tax (2023 NJ-1040
 * instructions, line 55: https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/2023/1040i.pdf ), and the credit for
 * the other state's tax (Schedule NJ-COJ) takes the income that state taxed and the tax due on its own return before
 * payments, not what was withheld (GIT-3W: https://www.nj.gov/treasury/taxation/pdf/pubs/tgi-ee/git3w.pdf ): the pay
 * statements have neither, so no New Jersey number is made up
 */
export interface TotalView { federal: FederalTotal; nj: NjTotal | null; otherStates: string[]; balance: number; children: number; notes: TaxNote[] }

/** the year's federal and New Jersey income tax of the household against what is paid, for one pay (YTD or projected) */
export function totalTax(rules: TaxRules, settings: HouseholdSettings, pay: PayYear | null, income: InvestmentIncome): TotalView {
  const h = householdFor(settings, pay).household;
  const r = taxReturns(rules, h, income);
  const tax = cents(r.after + r.foreignCredit);
  const foreign = cents(r.foreignCredit);
  const magi = r.fedWages + r.ordinary + r.preferential;
  const cc = childCredit(rules, settings.children, magi, r.after, r.fedWages);
  const child = cents(cc.nonRefundable);
  const refundable = cents(cc.refundable);
  const w = withholding(pay, income.withheld);
  const after = tax - foreign - child;
  const federal = after - cents(w.federal) - refundable;
  const njTax = cents(r.njTotal);
  const nj = njTax - cents(w.nj);
  const otherStates = otherStateLines(pay?.taxes ?? {});
  const counted = otherStates.length === 0;
  const notes: TaxNote[] = [];
  if (income.foreignTax > rules.federal.foreignCreditWithout1116) notes.push('form-1116');
  if (magi > rules.federal.niitThreshold) notes.push('niit');
  return {
    federal: {
      wages: usd(cents(r.fedWages)),
      deduction: h.deduction.kind === 'standard' ? rules.federal.standardDeduction : h.deduction.amount,
      tax: usd(tax),
      foreignCredit: usd(foreign),
      childCredit: usd(child),
      taxAfterCredits: usd(after),
      withheldAdp: w.federalAdp,
      withheldFidelity: w.federalFidelity,
      withheld: w.federal,
      refundableChildCredit: usd(refundable),
      balance: usd(federal),
    },
    nj: !counted ? null : { wages: usd(cents(r.njWages)), exemptions: 2 * rules.nj.exemptionPerSpouse + rules.nj.exemptionPerDependent * h.njDependents, tax: usd(njTax), withheld: w.nj, balance: usd(nj) },
    otherStates,
    balance: usd(counted ? federal + nj : federal),
    children: settings.children,
    notes,
  };
}

/** the parts add up: federal = tax - credits - paid, New Jersey = tax - withheld, total = both (federal alone without New Jersey), withheld = ADP + Fidelity */
export function totalAddsUp(v: TotalView): boolean {
  const f = v.federal;
  const same = (a: number, b: number) => cents(a) === cents(b);
  return same(f.withheld, f.withheldAdp + f.withheldFidelity)
    && same(f.taxAfterCredits, f.tax - f.foreignCredit - f.childCredit)
    && same(f.balance, f.taxAfterCredits - f.withheld - f.refundableChildCredit)
    && (!v.nj || same(v.nj.balance, v.nj.tax - v.nj.withheld))
    && same(v.balance, f.balance + (v.nj?.balance ?? 0));
}

/** what the card shows for a tax year: the pay of the year, its full year, the two views (none without the year's pay) */
interface TotalCard { pay: PayYear | null; projection: Projection | null; ytd: TotalView | null; full: TotalView | null }
export function totalCard(rules: TaxRules, settings: HouseholdSettings, store: WorkforceStore | null, year: string, income: InvestmentIncome, today: string): TotalCard {
  const pay = payOfYear(store, year);
  if (!pay) return { pay: null, projection: null, ytd: null, full: null };
  const projection = projectPay(pay, payOfYear(store, String(Number(year) - 1)), today, rules);
  return { pay, projection, ytd: totalTax(rules, settings, pay, income), full: projection.pay ? totalTax(rules, settings, projection.pay, income) : null };
}
