/// <reference lib="esnext" />
import type { Account, Dataset } from '../../shared/model';
import { taxable } from '../../shared/tax';
import { rulesFor } from '../../shared/tax-rules-2026';
import type { TaxSummary, TaxYtd } from '../../shared/tax-summary';
import type { Txn } from '../../shared/transactions';
import { investmentIncome, investmentTax, type Household, type InvestmentIncome, type InvestmentTax } from './taxes';

// What the Fidelity Taxes page shows (owner 2026-12-03: "I have a buffer about [amount] but this is exactly
// info what I want to see on line and constantly updating / calculation on my viewer"): for one tax year and the
// taxable accounts of the strip, Fidelity's Tax Info YTD summed, the tax the investments add and the room before the
// next rates (app/taxes.ts does the math). Pure: the page component only draws this

/** the tax years Fidelity's summary has any account of, the newest first */
export function taxYears(s: TaxSummary | undefined): string[] {
  if (!s) return [];
  return Object.keys(s.years).filter((y) => Object.keys(s.years[y] ?? {}).length > 0).sort().reverse();
}

/** the year chosen on the page while the summary has it, else the newest; '' with no year at all */
export const shownYear = (years: readonly string[], chosen: string): string => (years.indexOf(chosen) >= 0 ? chosen : years[0] ?? '');

/** the lines of the Income card, in the order of Fidelity's Tax Info page; `sub`: a part of the line above it */
export type IncomeKey = Exclude<keyof InvestmentIncome, 'asOf'>;
export const INCOME_LINES: ReadonlyArray<{ key: IncomeKey; sub?: boolean }> = [
  { key: 'ordinaryDividends' },
  { key: 'qualified', sub: true },
  { key: 'nonQualified', sub: true },
  { key: 'capGainDistributions' },
  { key: 'interest' },
  { key: 'treasuryInterest' },
  { key: 'otherOrdinary' },
  { key: 'shortTerm' },
  { key: 'longTerm' },
  { key: 'foreignTax' },
  { key: 'withheld' },
  { key: 'marginInterest' },
  { key: 'section199a' },
];

/** one shown account with its year so far */
interface TaxColumn { account: Account; ytd: TaxYtd; income: InvestmentIncome }
/** one line of the Income card: the sum and each account's part, in the order of `columns` */
export interface IncomeRow { key: IncomeKey; sub: boolean; total: number; byAccount: number[] }

/** one bar of the Room card: dollars left before `line` and the rate past it; `left` null = already in the top row */
type RoomKey = 'ordinary22' | 'preferential' | 'nj';
export interface RoomRow { key: RoomKey; left: number | null; line: number | null; used: number; rate: number | null }

export interface TaxPageView {
  year: string;
  taxableShown: number; // the shown accounts that are taxable, with or without data
  yearRead: boolean; // Fidelity's summary has the year for some account, shown or not
  columns: TaxColumn[];
  income: InvestmentIncome;
  rows: IncomeRow[];
  tax: InvestmentTax | null; // null when no shown account has the year
  room: RoomRow[];
  rulesYear: string; // the year of the rules counted with
  fallback: boolean; // the year has no rules of its own: the latest ones are used
}

// how far along the way to a line: 0 to 1
const share = (used: number, line: number): number => (line > 0 ? Math.min(1, Math.max(0, used / line)) : 0);

/** the rows of the Room card from the tax and the rules of the year */
export function roomRows(tax: InvestmentTax | null, year: string): RoomRow[] {
  const { rules } = rulesFor(year);
  const f = rules.federal;
  const at22 = f.ordinary.findIndex((b) => b.rate >= 0.22);
  const line22 = at22 > 0 ? f.ordinary[at22 - 1]!.upTo : 0;
  const linePref = f.preferential[0]!.upTo;
  if (!tax) {
    return [
      { key: 'ordinary22', left: null, line: line22, used: 0, rate: f.ordinary[at22]?.rate ?? null },
      { key: 'preferential', left: null, line: linePref, used: 0, rate: f.preferential[1]?.rate ?? null },
      { key: 'nj', left: null, line: null, used: 0, rate: null },
    ];
  }
  const r = tax.room;
  // the NJ row whose next rate is the one the room reaches: its top is the line
  const nj = rules.nj.brackets;
  const njAt = r.njNextRate === null ? -1 : nj.findIndex((b, i) => nj[i + 1]?.rate === r.njNextRate);
  const njLine = njAt >= 0 ? nj[njAt]!.upTo : null;
  return [
    { key: 'ordinary22', left: r.before22, line: line22, used: share(line22 - r.before22, line22), rate: f.ordinary[at22]?.rate ?? null },
    { key: 'preferential', left: r.beforePreferential15, line: linePref, used: share(linePref - r.beforePreferential15, linePref), rate: f.preferential[1]?.rate ?? null },
    { key: 'nj', left: r.njNext, line: njLine, used: njLine === null || r.njNext === null ? 1 : share(njLine - r.njNext, njLine), rate: r.njNextRate },
  ];
}

/**
 * The page for one year: the shown accounts that are taxable and have the year in Fidelity's summary (each a column of
 * the ⤢ table, in the strip's order), their income summed, the tax and the room for the household
 */
export function taxPage(ds: Dataset, accounts: readonly Account[], year: string, household: Household): TaxPageView {
  const shown = accounts.filter(taxable);
  const of = ds.taxSummary?.years[year] ?? {};
  const columns: TaxColumn[] = shown.filter((a) => !!of[a.number]).map((a) => ({ account: a, ytd: of[a.number]!, income: investmentIncome([of[a.number]!]) }));
  const income = investmentIncome(columns.map((c) => c.ytd));
  const rows: IncomeRow[] = INCOME_LINES.map((l) => ({ key: l.key, sub: !!l.sub, total: income[l.key], byAccount: columns.map((c) => c.income[l.key]) }));
  const { rules, fallback } = rulesFor(year);
  const tax = columns.length ? investmentTax(rules, household, income) : null;
  return { year, taxableShown: shown.length, yearRead: Object.keys(of).length > 0, columns, income, rows, tax, room: roomRows(tax, year), rulesYear: rules.year, fallback };
}

/** the marked qualified payments against box 1B (qualifiedCheck) */
export interface QualifiedCheck { marked: number; box1b: number; holds: boolean }
const cents = (x: number): number => Math.round(x * 100) / 100;
/**
 * Review FIN11: the payments of the year the transactions mark qualified (Fidelity's tax info detail, one mark per
 * payment: shared/tax.ts) in the accounts of the page, against box 1B of Fidelity's Tax Info YTD summary of the same
 * accounts. They agree to the cent unless a payment sits in both 1B and 1C or one read is behind the other. null without
 * transactions of those accounts, or when both are zero
 */
export function qualifiedCheck(rows: readonly Txn[] | undefined, view: Pick<TaxPageView, 'year' | 'columns' | 'income'>): QualifiedCheck | null {
  if (!rows || !view.columns.length) return null;
  const mine = new Set(view.columns.map((c) => c.account.number));
  let seen = false;
  let sum = 0;
  rows.forEach((r) => {
    if (!mine.has(r.account)) return;
    seen = true;
    // the tax info names a payment by its "as of" day when it has one (markQualified)
    if (!r.cancelled && r.qualified === 'yes' && (r.traded ?? r.date).slice(0, 4) === view.year) sum += r.net;
  });
  const marked = cents(sum);
  const box1b = cents(view.income.qualified);
  if (!seen || (marked === 0 && box1b === 0)) return null;
  return { marked, box1b, holds: Math.abs(marked - box1b) < 0.005 };
}
