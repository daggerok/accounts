/// <reference lib="esnext" />
// The 2024 tax rules, federal and New Jersey, Married Filing Jointly (shared/tax-rules.ts): each block names the page its
// numbers were read on (2026-12-24)
import type { TaxRules } from './tax-rules';

export const RULES_2024: TaxRules = {
  year: '2024',
  federal: {
    // Rev. Proc. 2023-34, the 2024 inflation adjustments: https://www.irs.gov/pub/irs-drop/rp-23-34.pdf
    standardDeduction: 29_200,
    ordinary: [
      { upTo: 23_200, rate: 0.10 },
      { upTo: 94_300, rate: 0.12 },
      { upTo: 201_050, rate: 0.22 },
      { upTo: 383_900, rate: 0.24 },
      { upTo: 487_450, rate: 0.32 },
      { upTo: 731_200, rate: 0.35 },
      { upTo: Infinity, rate: 0.37 },
    ],
    // Rev. Proc. 2023-34, the maximum zero rate and 15 percent amounts
    preferential: [
      { upTo: 94_050, rate: 0 },
      { upTo: 583_750, rate: 0.15 },
      { upTo: Infinity, rate: 0.20 },
    ],
    // the foreign tax credit without Form 1116, a joint return: https://www.irs.gov/pub/irs-prior/i1116--2024.pdf
    foreignCreditWithout1116: 600,
    // Schedule D line 21: https://www.irs.gov/pub/irs-prior/f1040sd--2024.pdf
    capitalLossLimit: 3_000,
    // https://www.irs.gov/pub/irs-prior/i8960--2024.pdf
    niitRate: 0.038,
    niitThreshold: 250_000,
    // 2,000 a child under 17, the 400,000 start and 5% of each 1,000 over it, Schedule 8812:
    // https://www.irs.gov/pub/irs-prior/f1040s8--2024.pdf ; the refundable 1,700 (the same Rev. Proc.) and
    // its 15% of earned income over 2,500: https://www.irs.gov/pub/irs-prior/i1040s8--2024.pdf
    childCredit: { perChild: 2_000, refundablePerChild: 1_700, phaseOutFrom: 400_000, phaseOutStep: 1_000, phaseOutPerStep: 50, earnedFloor: 2_500, earnedRate: 0.15 },
    // Notice 2023-75, the 402(g) limit and the catch-up from age 50 (7,500):
    // https://www.irs.gov/pub/irs-drop/n-23-75.pdf
    electiveDeferralLimit: 23_000,
    catchUp50: 7_500,
  },
  nj: {
    // Table B (joint return) and the exemptions of the NJ-1040 instructions:
    // https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/2024/1040i.pdf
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
