/// <reference lib="esnext" />
// The 2023 tax rules, federal and New Jersey, Married Filing Jointly (shared/tax-rules.ts): each block names the page its
// numbers were read on (2026-12-24)
import type { TaxRules } from './tax-rules';

export const RULES_2023: TaxRules = {
  year: '2023',
  federal: {
    // Rev. Proc. 2022-38, the 2023 inflation adjustments: https://www.irs.gov/pub/irs-drop/rp-22-38.pdf
    standardDeduction: 27_700,
    ordinary: [
      { upTo: 22_000, rate: 0.10 },
      { upTo: 89_450, rate: 0.12 },
      { upTo: 190_750, rate: 0.22 },
      { upTo: 364_200, rate: 0.24 },
      { upTo: 462_500, rate: 0.32 },
      { upTo: 693_750, rate: 0.35 },
      { upTo: Infinity, rate: 0.37 },
    ],
    // Rev. Proc. 2022-38, the maximum zero rate and 15 percent amounts
    preferential: [
      { upTo: 89_250, rate: 0 },
      { upTo: 553_850, rate: 0.15 },
      { upTo: Infinity, rate: 0.20 },
    ],
    // the foreign tax credit without Form 1116, a joint return: https://www.irs.gov/pub/irs-prior/i1116--2023.pdf
    foreignCreditWithout1116: 600,
    // Schedule D line 21: https://www.irs.gov/pub/irs-prior/f1040sd--2023.pdf
    capitalLossLimit: 3_000,
    // https://www.irs.gov/pub/irs-prior/i8960--2023.pdf
    niitRate: 0.038,
    niitThreshold: 250_000,
    // 2,000 a child under 17, the 400,000 start and 5% of each 1,000 over it, Schedule 8812:
    // https://www.irs.gov/pub/irs-prior/f1040s8--2023.pdf ; the refundable 1,600 (the same Rev. Proc.) and
    // its 15% of earned income over 2,500: https://www.irs.gov/pub/irs-prior/i1040s8--2023.pdf
    childCredit: { perChild: 2_000, refundablePerChild: 1_600, phaseOutFrom: 400_000, phaseOutStep: 1_000, phaseOutPerStep: 50, earnedFloor: 2_500, earnedRate: 0.15 },
    // Notice 2022-55, the 402(g) limit and the catch-up from age 50 (7,500):
    // https://www.irs.gov/pub/irs-drop/n-22-55.pdf
    electiveDeferralLimit: 22_500,
    catchUp50: 7_500,
  },
  nj: {
    // Table B (joint return) and the exemptions of the NJ-1040 instructions:
    // https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/2023/1040i.pdf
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
    exemptionPerSpouse: 1_000,
    exemptionPerDependent: 1_500,
  },
};
