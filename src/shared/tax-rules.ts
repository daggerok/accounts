/// <reference lib="esnext" />
// The tax rules the Taxes page counts with (owner 2026-12-03: "I have a buffer about [amount] but this
// is exactly info what I want to see on line and constantly updating / calculation on my viewer"): federal and New
// Jersey, Married Filing Jointly only (the one filing status the page supports). Each year has a file of its own
// (`tax-rules-<year>.ts`) naming the official page each number was read on, and a line in `RULES`; a year without its
// file is counted with the latest rules, and `rulesFor` says so
import { RULES_2023 } from './tax-rules-2023';
import { RULES_2024 } from './tax-rules-2024';
import { RULES_2025 } from './tax-rules-2025';
import { RULES_2026 } from './tax-rules-2026';

/** a rate up to an amount of taxable income ("not over"); the last one has no end (Infinity) */
export interface Bracket { upTo: number; rate: number }
/** a New Jersey row: tax = income x rate - subtract (NJ's own Table B) */
export interface NjBracket extends Bracket { subtract: number }

/**
 * The federal child tax credit for a child under 17: `perChild` each, lowered by `phaseOutPerStep` for each
 * `phaseOutStep` (or part of it) of modified AGI over `phaseOutFrom`; the part the tax does not use is refundable up to
 * `refundablePerChild` a child and `earnedRate` of the earned income over `earnedFloor`
 */
interface ChildCredit { perChild: number; refundablePerChild: number; phaseOutFrom: number; phaseOutStep: number; phaseOutPerStep: number; earnedFloor: number; earnedRate: number }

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

/** tax year -> its rules */
export const RULES: Record<string, TaxRules> = { '2023': RULES_2023, '2024': RULES_2024, '2025': RULES_2025, '2026': RULES_2026 };

/** the rules of a year; a year without its own uses the latest one, `fallback` says the page should tell */
export function rulesFor(year: string): { rules: TaxRules; fallback: boolean } {
  const own = RULES[year];
  if (own) return { rules: own, fallback: false };
  const latest = Object.keys(RULES).sort().pop()!;
  return { rules: RULES[latest]!, fallback: true };
}
