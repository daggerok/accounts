/// <reference lib="esnext" />
// The ADP Workforce pay under the scope tree (the plan, 2026-12-03: "All -> ADP -> ADP Workforce: salary, taxes,
// statements, tax forms"; "only ADP Workforce -> only salary and taxes pages"): the Work leaf of the strip stands while the
// Workforce read has a pay year or a W-2, and the Taxes page shows the pay of its year (the household the tax estimate
// starts from) whenever the Work leaf is shown. Pure: ui/PayTaxes.tsx draws it
import { PERIOD_YEARS, TAX_COLUMNS, type PayYear, type W2, type WorkforceStore } from '../../shared/adp/workforce';
import { allDatesRead, extraWithholding, periodsAddUp, type ExtraView } from './pay-periods';

/** the Workforce read has something to show: the Work leaf of the strip */
export const hasPay = (wf: WorkforceStore | null | undefined): boolean => !!wf && (wf.years.length > 0 || wf.w2.length > 0);

/** the years of the pay statements and the W-2s, the newest first, each once */
export const payYears = (wf: WorkforceStore | null | undefined): string[] =>
  wf ? Array.from(new Set(wf.years.map((y) => y.year).concat(wf.w2.map((w) => w.year)))).filter(Boolean).sort().reverse() : [];

const cents = (n: number): number => Math.round(n * 100);
/** a sum of dollars from whole cents, so the total of the lines is exactly the lines (no float drift) */
export const sumUsd = (xs: readonly number[]): number => xs.reduce((s, x) => s + cents(x), 0) / 100;

/**
 * The pay card of a year (F20, owner 2026-12-03: "later we will have same for ADP"): the YTD amounts of the newest pay
 * statement in the order of a W-2. The wages: gross, then the federal wages (like W-2 box 1: gross minus the pre-tax
 * 401(k) and the other pre-tax money) and the New Jersey wages (like box 16: New Jersey taxes the other pre-tax money,
 * only the 401(k) comes off). The taxes withheld by kind; the four main ones always stand, the New Jersey payroll taxes
 * and the rest only when the year has them. Then Retirement: the 401(k) and the other pre-tax money under one total
 */
export type WageKey = 'wages' | 'federalWages' | 'njWages';
export type TaxKey = 'federalTax' | 'socialSecurityTax' | 'medicareTax' | 'stateTax' | 'stateDisabilityTax' | 'stateUnemploymentTax' | 'familyLeaveTax' | 'otherTaxes';
export type DeductionKey = 'pretax401k' | 'roth401k' | 'otherPretax';
/** the tax lines in the card's order; `always`: shown at $0 too */
const TAX_LINES: ReadonlyArray<{ key: TaxKey; always?: boolean }> = [
  { key: 'federalTax', always: true },
  { key: 'socialSecurityTax', always: true },
  { key: 'medicareTax', always: true },
  { key: 'stateTax', always: true },
  { key: 'stateDisabilityTax' },
  { key: 'stateUnemploymentTax' },
  { key: 'familyLeaveTax' },
  { key: 'otherTaxes' },
];
const DEDUCTION_KEYS: readonly DeductionKey[] = ['pretax401k', 'roth401k', 'otherPretax'];

/** the ADP tax lines that make one column, by the same words the script sorts them with (shared/adp/workforce.ts) */
export function taxNamesOf(taxes: Record<string, number>, key: TaxKey): string[] {
  return Object.keys(taxes).filter((name) => {
    const hit = TAX_COLUMNS.find(([, re]) => re.test(name));
    return (hit ? hit[0] : 'otherTaxes') === key && taxes[name] !== 0;
  }).sort();
}

/** percent of a part in its total, 2 decimals; 0 of nothing */
const shareOf = (part: number, total: number): number => (total ? Math.round((cents(part) / cents(total)) * 10000) / 100 : 0);

/** what the pay card shows for a year */
interface PayView {
  year: string;
  pay: PayYear | null;
  wages: Array<{ key: WageKey; amount: number }>;
  taxes: Array<{ key: TaxKey; amount: number; names: string[]; share: number; lines: Array<{ name: string; amount: number }> }>; // share: percent of taxTotal; lines: the ADP lines of the kind
  taxTotal: number; // the lines above, summed from cents
  adpTaxTotal: number; // every ADP tax line by its name, summed from cents: the check that no line was lost
  deductions: Array<{ key: DeductionKey; amount: number; share: number }>; // share: percent of retirementTotal
  retirementTotal: number; // the three deductions, summed from cents: the Retirement heading (owner 2026-12-24)
  w2: W2[];
  extra: ExtraView[]; // the additional withholding, federal then New Jersey; a year whose statements are not read: exact ones only
  periodsOk: boolean | null; // the statements add up to the YTD amounts; null while not every one is read
}

export function payView(wf: WorkforceStore | null | undefined, year: string): PayView {
  const pay = wf?.years.find((y) => y.year === year) ?? null;
  const w2 = (wf?.w2 ?? []).filter((w) => w.year === year);
  if (!pay) return { year, pay, wages: [], taxes: [], taxTotal: 0, adpTaxTotal: 0, deductions: [], retirementTotal: 0, w2, extra: [], periodsOk: null };
  const shown = TAX_LINES.filter((l) => l.always || pay[l.key] !== 0);
  const taxTotal = sumUsd(shown.map((l) => pay[l.key]));
  const taxes = shown.map((l) => {
    const names = taxNamesOf(pay.taxes, l.key);
    const share = shareOf(pay[l.key], taxTotal);
    return { key: l.key, amount: pay[l.key], names, share, lines: names.map((name) => ({ name, amount: pay.taxes[name]! })) };
  });
  const retirementTotal = sumUsd(DEDUCTION_KEYS.map((key) => pay[key]));
  const tracked = (wf?.years ?? []).map((y) => y.year).sort().reverse().slice(0, PERIOD_YEARS).includes(year);
  const statements = wf?.statements ?? [];
  const extra = (['federalTax', 'stateTax'] as const).map((key) => extraWithholding(pay, statements, key)).filter((x) => tracked || x.kind === 'exact');
  return {
    year,
    pay,
    wages: [
      { key: 'wages', amount: pay.wages },
      { key: 'federalWages', amount: federalWages(pay) },
      { key: 'njWages', amount: njWages(pay) },
    ],
    taxes,
    taxTotal,
    adpTaxTotal: sumUsd(Object.keys(pay.taxes).map((name) => pay.taxes[name]!)),
    deductions: DEDUCTION_KEYS.map((key) => ({ key, amount: pay[key], share: shareOf(pay[key], retirementTotal) })),
    retirementTotal,
    w2,
    extra,
    periodsOk: tracked && allDatesRead(pay, statements) ? periodsAddUp(pay, statements) : null,
  };
}

/** the federal wages of the year so far, like W-2 box 1: gross - pre-tax 401(k) - other pre-tax, from cents */
export const federalWages = (pay: Pick<PayYear, 'wages' | 'pretax401k' | 'otherPretax'>): number => (cents(pay.wages) - cents(pay.pretax401k) - cents(pay.otherPretax)) / 100;
/** the New Jersey wages of the year so far, like W-2 box 16: gross - pre-tax 401(k) (New Jersey taxes the other pre-tax money) */
export const njWages = (pay: Pick<PayYear, 'wages' | 'pretax401k'>): number => (cents(pay.wages) - cents(pay.pretax401k)) / 100;
