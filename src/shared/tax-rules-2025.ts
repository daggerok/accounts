/// <reference lib="esnext" />
// The 2025 tax rules, federal and New Jersey, Married Filing Jointly (shared/tax-rules.ts): each block names the page its
// numbers were read on (2026-12-24)
import type { TaxRules } from './tax-rules';

export const RULES_2025: TaxRules = {
  year: '2025',
  federal: {
    // Rev. Proc. 2024-40, the 2025 inflation adjustments: https://www.irs.gov/pub/irs-drop/rp-24-40.pdf
    // changed during the year: Public Law 119-21 (July 4, 2025) raised the 30,000 of Rev. Proc. 2024-40 to 31,500, section
    // 3.01 of Rev. Proc. 2025-32: https://www.irs.gov/pub/irs-drop/rp-25-32.pdf
    standardDeduction: 31_500,
    ordinary: [
      { upTo: 23_850, rate: 0.10 },
      { upTo: 96_950, rate: 0.12 },
      { upTo: 206_700, rate: 0.22 },
      { upTo: 394_600, rate: 0.24 },
      { upTo: 501_050, rate: 0.32 },
      { upTo: 751_600, rate: 0.35 },
      { upTo: Infinity, rate: 0.37 },
    ],
    // Rev. Proc. 2024-40, the maximum zero rate and 15 percent amounts
    preferential: [
      { upTo: 96_700, rate: 0 },
      { upTo: 600_050, rate: 0.15 },
      { upTo: Infinity, rate: 0.20 },
    ],
    // the foreign tax credit without Form 1116, a joint return: https://www.irs.gov/pub/irs-prior/i1116--2025.pdf
    foreignCreditWithout1116: 600,
    // Schedule D line 21: https://www.irs.gov/pub/irs-prior/f1040sd--2025.pdf
    capitalLossLimit: 3_000,
    // https://www.irs.gov/pub/irs-prior/i8960--2025.pdf
    niitRate: 0.038,
    niitThreshold: 250_000,
    // 2,200 a child under 17: the same law raised 2,000 for 2025, section 2.03 of Rev. Proc. 2025-32; the
    // 400,000 start and 5% of each 1,000 over it, Schedule 8812:
    // https://www.irs.gov/pub/irs-prior/f1040s8--2025.pdf ; the refundable 1,700 (Rev. Proc. 2024-40) and
    // its 15% of earned income over 2,500: https://www.irs.gov/pub/irs-prior/i1040s8--2025.pdf
    childCredit: { perChild: 2_200, refundablePerChild: 1_700, phaseOutFrom: 400_000, phaseOutStep: 1_000, phaseOutPerStep: 50, earnedFloor: 2_500, earnedRate: 0.15 },
    // Notice 2024-80, the 402(g) limit and the catch-up from age 50 (the higher
    // one of ages 60 to 63 is not modelled): https://www.irs.gov/pub/irs-drop/n-24-80.pdf
    electiveDeferralLimit: 23_500,
    catchUp50: 7_500,
  },
  nj: {
    // Table B (joint return) and the exemptions of the NJ-1040 instructions:
    // https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/2025/1040i.pdf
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
