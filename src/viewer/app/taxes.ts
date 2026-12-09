/// <reference lib="esnext" />
import type { TaxYtd } from '../../shared/tax-summary';
import type { Bracket, NjBracket, TaxRules } from '../../shared/tax-rules-2026';

// What the investments add to the household's tax this year, federal and New Jersey, and how much room is left before
// the next rate (owner 2026-12-03: "I have a buffer about [amount] but this is exactly info what I want to
// see on line and constantly updating / calculation on my viewer"). Pure: the household comes from Settings -> Taxes,
// the income from Fidelity's Tax Info YTD of the shown accounts. Cents stay in the math, the page rounds for display.
// An estimate from preliminary numbers, not tax advice

/** the household's inputs; one filing status and one state for now */
export interface Household {
  filing: 'mfj';
  state: 'NJ';
  grossWages: number;
  pretax401k: number; // lowers federal and NJ wages (NJ excludes a 401(k) only)
  otherPretax: number; // health, HSA, FSA, commuter: lowers federal wages only, NJ taxes them
  njDependents: number;
  deduction: { kind: 'standard' } | { kind: 'itemized'; amount: number };
}
export const DEFAULT_HOUSEHOLD: Household = { filing: 'mfj', state: 'NJ', grossWages: 125_000, pretax401k: 0, otherPretax: 0, njDependents: 2, deduction: { kind: 'standard' } };

/** the year so far of the shown accounts, summed by how it is taxed */
export interface InvestmentIncome {
  nonQualified: number; // 1099-DIV 1C
  qualified: number; // 1099-DIV 1B
  ordinaryDividends: number; // 1099-DIV 1A (qualified and non-qualified together)
  capGainDistributions: number; // 1099-DIV 2: always long-term
  interest: number; // 1099-INT 1
  treasuryInterest: number; // 1099-INT 3: federal only, New Jersey does not tax it
  otherOrdinary: number; // 1099-MISC 2, 3, 8 and 1099-OID 1, 8
  shortTerm: number;
  longTerm: number;
  foreignTax: number; // 1099-DIV 7 + 1099-INT 6
  withheld: number; // federal: 1099-DIV 4 + 1099-INT 4 + 1099-MISC 4
  marginInterest: number; // 1099-OIF 3
  section199a: number; // 1099-DIV 5
  asOf: string; // the oldest day of Fidelity's numbers; '' when none
}

const BOXES: Record<Exclude<keyof InvestmentIncome, 'shortTerm' | 'longTerm' | 'asOf'>, string[]> = {
  nonQualified: ['1099-DIV 1C'],
  qualified: ['1099-DIV 1B'],
  ordinaryDividends: ['1099-DIV 1A'],
  capGainDistributions: ['1099-DIV 2'],
  interest: ['1099-INT 1'],
  treasuryInterest: ['1099-INT 3'],
  otherOrdinary: ['1099-MISC 2', '1099-MISC 3', '1099-MISC 8', '1099-OID 1', '1099-OID 8'],
  foreignTax: ['1099-DIV 7', '1099-INT 6'],
  withheld: ['1099-DIV 4', '1099-INT 4', '1099-MISC 4'],
  marginInterest: ['1099-OIF 3'],
  section199a: ['1099-DIV 5'],
};
// sums to the cent: 0.1 + 0.2 stays 0.3
const cents = (x: number): number => Math.round(x * 100) / 100;

export function investmentIncome(ytds: readonly TaxYtd[]): InvestmentIncome {
  const out: InvestmentIncome = { nonQualified: 0, qualified: 0, ordinaryDividends: 0, capGainDistributions: 0, interest: 0, treasuryInterest: 0, otherOrdinary: 0, shortTerm: 0, longTerm: 0, foreignTax: 0, withheld: 0, marginInterest: 0, section199a: 0, asOf: '' };
  const keys = Object.keys(BOXES) as Array<keyof typeof BOXES>;
  ytds.forEach((t) => {
    keys.forEach((k) => BOXES[k].forEach((box) => { out[k] = cents(out[k] + (t.boxes[box] ?? 0)); }));
    out.shortTerm = cents(out.shortTerm + (t.shortTerm ?? 0));
    out.longTerm = cents(out.longTerm + (t.longTerm ?? 0));
    if (t.asOf && (!out.asOf || t.asOf < out.asOf)) out.asOf = t.asOf;
  });
  return out;
}

/** the tax on an income through brackets; nothing on zero or less */
export function bracketTax(brackets: readonly Bracket[], income: number): number {
  let tax = 0;
  let from = 0;
  for (let i = 0; i < brackets.length && income > from; i++) {
    tax += (Math.min(income, brackets[i]!.upTo) - from) * brackets[i]!.rate;
    from = brackets[i]!.upTo;
  }
  return tax;
}
/** the bracket the NEXT dollar over `income` falls in (at exactly a line it is the higher one) */
export function nextBracket<B extends Bracket>(brackets: readonly B[], income: number): { index: number; bracket: B } {
  let i = 0;
  while (i < brackets.length - 1 && Math.max(0, income) >= brackets[i]!.upTo) i++;
  return { index: i, bracket: brackets[i]! };
}

/**
 * Federal tax on taxable income made of an ordinary part and a preferential part (qualified dividends, net long-term
 * gain): the ordinary part fills the brackets first, the preferential part sits on top at 0, 15 or 20% by the TOTAL
 * taxable income. A deduction bigger than the ordinary part (ordinary below zero) eats into the preferential part;
 * taxable income is never below zero. The rate schedule, not the 1040's $50 tax table
 */
export function federalTax(rules: TaxRules, ordinaryTaxable: number, preferential: number): number {
  const total = Math.max(0, ordinaryTaxable + Math.max(0, preferential));
  const pref = Math.min(Math.max(0, preferential), total);
  const ordinary = total - pref;
  let tax = bracketTax(rules.federal.ordinary, ordinary);
  let from = 0;
  rules.federal.preferential.forEach((b) => {
    const lo = Math.max(ordinary, from);
    const hi = Math.min(total, b.upTo);
    if (hi > lo) tax += (hi - lo) * b.rate;
    from = b.upTo;
  });
  return tax;
}

/** New Jersey tax by Table B: income x rate - subtract of its row ("not over" the row's top) */
export function njTax(rules: TaxRules, njTaxable: number): number {
  if (njTaxable <= 0) return 0;
  const rows: readonly NjBracket[] = rules.nj.brackets;
  let i = 0;
  while (i < rows.length - 1 && njTaxable > rows[i]!.upTo) i++;
  return njTaxable * rows[i]!.rate - rows[i]!.subtract;
}

/**
 * Short and long term net against each other first: what is left is an ordinary gain (net short-term), a preferential
 * one (net long-term) or a loss against ordinary income, at most `limit` (the rest carries forward)
 */
export function netCapital(shortTerm: number, longTerm: number, limit: number): { ordinary: number; preferential: number; carryover: number } {
  const net = shortTerm + longTerm;
  if (shortTerm >= 0 && longTerm >= 0) return { ordinary: shortTerm, preferential: longTerm, carryover: 0 };
  if (net >= 0) return longTerm >= 0 ? { ordinary: 0, preferential: net, carryover: 0 } : { ordinary: net, preferential: 0, carryover: 0 };
  return { ordinary: Math.max(net, -limit), preferential: 0, carryover: Math.max(0, -net - limit) };
}

/** the reasons the estimate may be off, for the page to explain */
export type TaxNote = 'form-1116' | 'niit';

export interface InvestmentTax {
  federal: {
    added: number; // after - before
    before: number; // the household's tax on the wages alone
    after: number; // with the investments, after the foreign tax credit
    marginalOrdinary: number; // the ordinary rate of the next dollar
    preferentialRate: number; // the rate of the next qualified dividend or long-term dollar
    foreignCredit: number;
  };
  nj: { added: number; marginal: number };
  total: number;
  effectiveRate: number | null; // total / the investment income the federal return counts; null when that is not above zero
  room: {
    before22: number; // ordinary taxable income left before the 22% line
    beforePreferential15: number; // total taxable income left before qualified dividends leave 0%
    njNext: number | null; // NJ taxable income left before the next NJ rate; null in the top row
    njNextRate: number | null;
  };
  nextDollar: { shortTerm: number }; // federal + NJ rate of one more dollar of short-term gain
  notes: TaxNote[];
}

// the two returns of one household and one income, before any rate or room (the Total Tax Summary, app/total-tax.ts,
// takes the whole federal and New Jersey tax from them too)
export function taxReturns(rules: TaxRules, h: Household, x: InvestmentIncome) {
  const f = rules.federal;
  const fedWages = h.grossWages - h.pretax401k - h.otherPretax;
  const njWages = h.grossWages - h.pretax401k;
  const deduction = h.deduction.kind === 'standard' ? f.standardDeduction : h.deduction.amount;
  const capital = netCapital(x.shortTerm, x.longTerm + x.capGainDistributions, f.capitalLossLimit);
  const ordinary = x.nonQualified + x.interest + x.treasuryInterest + x.otherOrdinary + capital.ordinary;
  const preferential = x.qualified + capital.preferential;
  const base = fedWages - deduction;
  // Section 199A (1099-DIV box 5, REIT dividends; Form 8995): 20% of it comes off the federal taxable income, at most 20%
  // of that income without the net capital gain (qualified dividends and long-term gains). New Jersey has no such deduction
  const qbi = 0.2 * Math.min(Math.max(0, x.section199a), Math.max(0, base + ordinary));
  const before = federalTax(rules, base, 0);
  const gross = federalTax(rules, base + ordinary - qbi, preferential);
  const foreignCredit = Math.min(x.foreignTax, f.foreignCreditWithout1116, gross); // the credit never makes tax negative
  const after = gross - foreignCredit;
  const total = Math.max(0, base + ordinary - qbi + preferential);
  const ordinaryTaxable = total - Math.min(Math.max(0, preferential), total);
  const exemptions = 2 * rules.nj.exemptionPerSpouse + rules.nj.exemptionPerDependent * h.njDependents;
  const njBefore = Math.max(0, njWages - exemptions);
  // NJ: no lower rate for dividends or gains, a net loss counts as zero, Treasury interest not taxed, no foreign credit;
  // exemptions the wages leave unused take their part of the investments
  const njTaxable = Math.max(0, njWages - exemptions + x.ordinaryDividends + x.interest + x.otherOrdinary + Math.max(0, x.shortTerm + x.longTerm + x.capGainDistributions));
  const njAdded = njTax(rules, njTaxable) - njTax(rules, njBefore);
  return { fedWages, njWages, ordinary, preferential, qbi, before, after, foreignCredit, total, ordinaryTaxable, njTaxable, njAdded, njTotal: njTax(rules, njTaxable) };
}

export function investmentTax(rules: TaxRules, household: Household, income: InvestmentIncome): InvestmentTax {
  const f = rules.federal;
  const r = taxReturns(rules, household, income);
  const added = r.after - r.before;
  const total = added + r.njAdded;
  const counted = r.ordinary + r.preferential;
  const line22 = f.ordinary.findIndex((b) => b.rate >= 0.22);
  const start22 = line22 > 0 ? f.ordinary[line22 - 1]!.upTo : 0;
  const nj = nextBracket(rules.nj.brackets, r.njTaxable);
  const top = nj.index === rules.nj.brackets.length - 1;
  // one more cent of short-term gain, as a rate: catches the bump zone (12% on it plus 15% on the qualified dividends
  // it pushes over the 0% line) and a loss beyond the limit (costs nothing)
  const CENT = 0.01;
  const more = taxReturns(rules, household, { ...income, shortTerm: income.shortTerm + CENT });
  const nextShort = ((more.after - more.before) + more.njAdded - total) / CENT;
  const notes: TaxNote[] = [];
  if (income.foreignTax > f.foreignCreditWithout1116) notes.push('form-1116');
  if (r.fedWages + counted > f.niitThreshold) notes.push('niit');
  return {
    federal: {
      added,
      before: r.before,
      after: r.after,
      marginalOrdinary: nextBracket(f.ordinary, r.ordinaryTaxable).bracket.rate,
      preferentialRate: nextBracket(f.preferential, r.total).bracket.rate,
      foreignCredit: r.foreignCredit,
    },
    nj: { added: r.njAdded, marginal: nj.bracket.rate },
    total,
    effectiveRate: counted > 0 ? total / counted : null,
    room: {
      before22: Math.max(0, start22 - r.ordinaryTaxable),
      beforePreferential15: Math.max(0, f.preferential[0]!.upTo - r.total),
      njNext: top ? null : nj.bracket.upTo - r.njTaxable,
      njNextRate: top ? null : rules.nj.brackets[nj.index + 1]!.rate,
    },
    nextDollar: { shortTerm: Math.round(nextShort * 1e6) / 1e6 },
    notes,
  };
}
