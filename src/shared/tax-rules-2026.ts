/// <reference lib="esnext" />
// The 2026 tax rules, federal and New Jersey, Married Filing Jointly (shared/tax-rules.ts): each block names the page its
// numbers were read on
import type { TaxRules } from './tax-rules';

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
