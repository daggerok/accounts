/// <reference lib="esnext" />
// The 2026 tax rules the Taxes page counts with (owner 2026-12-03: "I have a buffer about [amount] but this
// is exactly info what I want to see on line and constantly updating / calculation on my viewer"): federal and New
// Jersey, Married Filing Jointly only (the one filing status the page supports). Each block names the page its numbers
// were read on. A later year gets its own file next to this one (`tax-rules-2027.ts` exporting a `TaxRules`) and one
// more line in `RULES`; a year without its file is counted with the latest rules, and `rulesFor` says so

/** a rate up to an amount of taxable income ("not over"); the last one has no end (Infinity) */
export interface Bracket { upTo: number; rate: number }
/** a New Jersey row: tax = income x rate - subtract (NJ's own Table B) */
export interface NjBracket extends Bracket { subtract: number }

/**
 * The federal child tax credit for a child under 17: `perChild` each, lowered by `phaseOutPerStep` for each
 * `phaseOutStep` (or part of it) of modified AGI over `phaseOutFrom`; the part the tax does not use is refundable up to
 * `refundablePerChild` a child and `earnedRate` of the earned income over `earnedFloor`
 */
export interface ChildCredit { perChild: number; refundablePerChild: number; phaseOutFrom: number; phaseOutStep: number; phaseOutPerStep: number; earnedFloor: number; earnedRate: number }

export interface TaxRules {
  year: string;
  federal: {
    standardDeduction: number;
    ordinary: Bracket[];
    // qualified dividends and long-term gains, by TOTAL taxable income: they sit on top of the ordinary income
    preferential: Bracket[];
    foreignCreditWithout1116: number;
    capitalLossLimit: number;
    niitRate: number;
    niitThreshold: number; // modified AGI
    childCredit: ChildCredit;
    // the 402(g) limit of the employee's 401(k) deferrals (pre-tax and Roth together) and the catch-up from age 50
    electiveDeferralLimit: number;
    catchUp50: number;
  };
  nj: { brackets: NjBracket[]; exemptionPerSpouse: number; exemptionPerDependent: number };
}

export const RULES_2026: TaxRules = {
  year: '2026',
  federal: {
    // Rev. Proc. 2025-32, the 2026 inflation adjustments: https://www.irs.gov/pub/irs-drop/rp-25-32.pdf
    standardDeduction: 32_200,
    ordinary: [
      { upTo: 24_800, rate: 0.10 },
      { upTo: 100_800, rate: 0.12 },
      { upTo: 211_400, rate: 0.22 },
      { upTo: 403_550, rate: 0.24 },
      { upTo: 512_450, rate: 0.32 },
      { upTo: 768_700, rate: 0.35 },
      { upTo: Infinity, rate: 0.37 },
    ],
    // the same Rev. Proc., the maximum zero rate and 15 percent amounts
    preferential: [
      { upTo: 98_900, rate: 0 },
      { upTo: 613_700, rate: 0.15 },
      { upTo: Infinity, rate: 0.20 },
    ],
    // the foreign tax credit without Form 1116: all of the foreign income passive and on a 1099
    // https://www.irs.gov/instructions/i1116
    foreignCreditWithout1116: 600,
    // a net capital loss against other income, the rest carries forward: https://www.irs.gov/taxtopics/tc409
    capitalLossLimit: 3_000,
    // net investment income tax, not indexed: https://www.irs.gov/taxtopics/tc559
    niitRate: 0.038,
    niitThreshold: 250_000,
    // the same Rev. Proc. (2,200 a child under 17, refundable up to 1,700); the 400,000 MFJ phase-out start and the 50 per
    // 1,000 step are the law, not indexed, and the refundable part's 15% of earned income over 2,500 too (26 U.S.C. 24(b),
    // (d), (h)): https://www.law.cornell.edu/uscode/text/26/24 and the Schedule 8812 instructions
    childCredit: { perChild: 2_200, refundablePerChild: 1_700, phaseOutFrom: 400_000, phaseOutStep: 1_000, phaseOutPerStep: 50, earnedFloor: 2_500, earnedRate: 0.15 },
    // Rev. Proc. 2025-32 (Notice 2025-67): the 2026 402(g) limit 24,500, the age 50 catch-up 8,000 (no age setting yet)
    electiveDeferralLimit: 24_500,
    catchUp50: 8_000,
  },
  nj: {
    // Table B (married filing jointly) of the NJ-1040-ES: https://www.nj.gov/treasury/taxation/pdf/current/1040esi.pdf
    brackets: [
      { upTo: 20_000, rate: 0.014, subtract: 0 },
      { upTo: 50_000, rate: 0.0175, subtract: 70 },
      { upTo: 70_000, rate: 0.0245, subtract: 420 },
      { upTo: 80_000, rate: 0.035, subtract: 1_154.5 },
      { upTo: 150_000, rate: 0.05525, subtract: 2_775 },
      { upTo: 500_000, rate: 0.0637, subtract: 4_042.5 },
      { upTo: 1_000_000, rate: 0.0897, subtract: 17_042.5 },
      { upTo: Infinity, rate: 0.1075, subtract: 34_842.5 },
    ],
    // no standard deduction, the exemptions only: https://www.nj.gov/treasury/taxation/git_over.shtml
    exemptionPerSpouse: 1_000,
    exemptionPerDependent: 1_500,
  },
};

/** tax year -> its rules */
export const RULES: Record<string, TaxRules> = { '2026': RULES_2026 };

/** the rules of a year; a year without its own uses the latest one, `fallback` says the page should tell */
export function rulesFor(year: string): { rules: TaxRules; fallback: boolean } {
  const own = RULES[year];
  if (own) return { rules: own, fallback: false };
  const latest = Object.keys(RULES).sort().pop()!;
  return { rules: RULES[latest]!, fallback: true };
}
