/// <reference lib="esnext" />
// The ADP Workforce pay under the scope tree (the plan, 2026-12-03: "All -> ADP -> ADP Workforce: salary, taxes,
// statements, tax forms"; "only ADP Workforce -> only salary and taxes pages"): the Work leaf of the strip stands while the
// Workforce read has a pay year or a W-2, and the Taxes page shows the pay of its year (the household the tax estimate
// starts from) whenever the Work leaf is shown. Pure: ui/PayTaxes.tsx draws it
import { TAX_COLUMNS, taxColumns, type PayDeduction, type PayStatement, type PayYear, type W2, type WorkforceStore } from '../../shared/adp/workforce';
import { localToday } from '../../shared/dates';
import { scaleRange, type ScalePeriod } from './tax-periods';
import { allDatesRead, datesRead, extraWithholding, listStart, periodsAddUp, type ExtraView } from './pay-periods';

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
 * and the rest only when the year has them. Then two groups (owner 2026-12-24): Retirement, the pre-tax and the Roth
 * 401(k), and Benefits, every other deduction by ADP's own name. A reimbursement is neither: a line of its own after them
 */
export type WageKey = 'wages' | 'federalWages' | 'njWages';
export type TaxKey = 'federalTax' | 'socialSecurityTax' | 'medicareTax' | 'stateTax' | 'stateDisabilityTax' | 'stateUnemploymentTax' | 'familyLeaveTax' | 'otherTaxes';
export type DeductionKey = 'pretax401k' | 'roth401k';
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

/** the ADP tax lines that make one column, by the same words the script sorts them with (shared/adp/workforce.ts) */
export function taxNamesOf(taxes: Record<string, number>, key: TaxKey): string[] {
  return Object.keys(taxes).filter((name) => {
    const hit = TAX_COLUMNS.find(([, re]) => re.test(name));
    return (hit ? hit[0] : 'otherTaxes') === key && taxes[name] !== 0;
  }).sort();
}

// what every state's line says; the rest of the name is the state ("NY State Income Tax" -> "NY")
const STATE_WORDS = /\b(state|income|taxe?s?|withholding|withheld|addl|additional|extra)\b|[^a-z ]/gi;
/** the ADP lines of an income tax withheld for a state other than New Jersey; a line that names no state is New Jersey's */
export const otherStateLines = (taxes: Record<string, number>): string[] =>
  taxNamesOf(taxes, 'stateTax').filter((name) => !/\b(NJ|New Jersey)\b/i.test(name) && name.replace(STATE_WORDS, ' ').trim() !== '');

/** percent of a part in its total, 2 decimals; 0 of nothing */
const shareOf = (part: number, total: number): number => (total ? Math.round((cents(part) / cents(total)) * 10000) / 100 : 0);

/** a part of the Retirement heading; null: the paychecks were read without the names of their deductions */
export interface RetirementLine { key: DeductionKey; amount: number | null; share: number | null }
/** a deduction by ADP's own name; `back`: money paid to you (a reimbursement), no share and not in the total */
export interface BenefitLine { name: string; category: string; pretax: boolean; amount: number; share: number | null; back: boolean }

/** what the pay card shows for a year or a period */
interface PayView {
  year: string;
  period: ScalePeriod;
  from: string; // '': All
  to: string;
  pay: PayYear | null; // the amounts shown: a year's own, or the years or paychecks of the period summed in its shape
  payDates: number;
  listFrom: string | null; // YTD: ADP's list starts in the middle of this year, its first pay date there
  unread: { read: number; of: number } | null; // pay dates of the years the period touches, while some are still to be read
  wages: Array<{ key: WageKey; amount: number }>;
  taxes: Array<{ key: TaxKey; amount: number; names: string[]; share: number; lines: Array<{ name: string; amount: number }>; extra: ExtraView | null }>; // extra: the additional withholding inside the line, when known and not a line of its own; share: percent of taxTotal; lines: the ADP lines of the kind
  taxTotal: number; // the lines above, summed from cents
  adpTaxTotal: number; // every ADP tax line by its name, summed from cents: the check that no line was lost
  retirement: RetirementLine[]; // the two 401(k) lines (owner 2026-12-24), share: percent of retirementTotal
  retirementTotal: number | null;
  reimbursements: BenefitLine[]; // not a benefit (owner 2026-12-24): apart from the group and its total
  benefits: BenefitLine[]; // every other deduction, the largest first, money paid to you last; share: percent of benefitsTotal
  benefitsTotal: number;
  notSplit: number; // the other pre-tax money whose names are not read yet, in benefitsTotal
  notSplitShare: number;
  benefitsOk: boolean | null; // the pre-tax benefits add up to ADP's other pre-tax money; null while names are missing
  w2: W2[]; // YTD only, like extra and periodsOk
  extra: ExtraView[]; // the additional withholding, federal then New Jersey; only with an amount, still reading, or not known for every paycheck
  periodsOk: boolean | null; // the statements add up to the YTD amounts; null while not every one is read or when ADP does not list them from January
}

const isBenefit = (d: PayDeduction): boolean => /^benefits$/i.test(d.category);
/** ADP's Reimbursement line, whatever its category: only this name, no guess about others */
const isReimbursement = (d: PayDeduction): boolean => /^reimbursements?$/i.test(d.name.trim());
const isRetirement = (d: PayDeduction): boolean => /^retirement$/i.test(d.category);
// the same words the script sorts the 401(k) money with (shared/adp/workforce.ts parseStatement)
const isRoth = (d: PayDeduction): boolean => isRetirement(d) && !d.pretax && /roth/i.test(d.name);
const isPretax401k = (d: PayDeduction): boolean => isRetirement(d) && d.pretax;

/** what a period sums: whole years or single paychecks. `roth401k` is null where only the deduction lines can tell it */
type PayPart = Pick<PayYear, 'wages' | 'pretax401k' | 'otherPretax' | 'taxes' | 'deductions'> & { day: string; dates: number; roth401k: number | null; columns: Pick<PayYear, TaxKey> };
const ofYear = (y: PayYear): PayPart => ({ ...y, day: y.readPayDate, dates: y.payDates, columns: y });
const ofPaycheck = (s: PayStatement): PayPart => ({
  day: s.payDate, dates: 0, wages: s.gross, pretax401k: s.pretax401k, otherPretax: s.otherPretax, taxes: s.taxes, deductions: s.deductions, columns: taxColumns(s.taxes),
  roth401k: s.deductions ? sumUsd(s.deductions.filter(isRoth).map((d) => d.amount)) : null,
});

/** records of amounts by name as one, summed from cents */
function byName(list: ReadonlyArray<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = {};
  list.forEach((x) => Object.keys(x).forEach((name) => { out[name] = sumUsd([out[name] ?? 0, x[name]!]); }));
  return out;
}

/** the parts of a period (not empty, the oldest first) as one record in the shape of a year */
function sumPay(year: string, parts: readonly PayPart[], payDates: number, asOf: string): PayYear {
  const sum = (key: 'wages' | 'pretax401k' | 'otherPretax'): number => sumUsd(parts.map((x) => x[key]));
  const last = parts[parts.length - 1]!.day;
  const tax = (key: TaxKey): number => sumUsd(parts.map((x) => x.columns[key]));
  return {
    year, lastPayDate: last, payDates, readPayDate: last, asOf, wages: sum('wages'), pretax401k: sum('pretax401k'), otherPretax: sum('otherPretax'), roth401k: sumUsd(parts.map((x) => x.roth401k ?? 0)),
    federalTax: tax('federalTax'), socialSecurityTax: tax('socialSecurityTax'), medicareTax: tax('medicareTax'), stateTax: tax('stateTax'), stateDisabilityTax: tax('stateDisabilityTax'),
    familyLeaveTax: tax('familyLeaveTax'), stateUnemploymentTax: tax('stateUnemploymentTax'), otherTaxes: tax('otherTaxes'), taxes: byName(parts.map((x) => x.taxes)),
  };
}

/** the two groups of deductions: Retirement (the 401(k) lines) and Benefits (every other line by its name), and the reimbursements apart */
function deductionGroups(parts: readonly PayPart[]): Pick<PayView, 'retirement' | 'retirementTotal' | 'reimbursements' | 'benefits' | 'benefitsTotal' | 'notSplit' | 'notSplitShare' | 'benefitsOk'> {
  const pretax401k = sumUsd(parts.map((x) => x.pretax401k));
  const roth401k = parts.some((x) => x.roth401k === null) ? null : sumUsd(parts.map((x) => x.roth401k!));
  const retirementTotal = roth401k === null ? null : sumUsd([pretax401k, roth401k]);
  const retirement = ([['pretax401k', pretax401k], ['roth401k', roth401k]] as const).map(([key, amount]) => ({ key, amount, share: amount === null || retirementTotal === null ? null : shareOf(amount, retirementTotal) }));

  const lines = new Map<string, PayDeduction>();
  parts.flatMap((x) => x.deductions ?? []).filter((d) => !isPretax401k(d) && !isRoth(d)).forEach((d) => {
    const key = [d.category, d.name, d.pretax].join('|');
    lines.set(key, { ...d, amount: sumUsd([lines.get(key)?.amount ?? 0, d.amount]) });
  });
  const missing = parts.filter((x) => !x.deductions);
  const notSplit = sumUsd(missing.map((x) => x.otherPretax));
  const all = Array.from(lines.values()).filter((d) => d.amount !== 0).map((d) => ({ ...d, back: !isBenefit(d) && !isRetirement(d) && d.amount < 0 }));
  const benefitsTotal = sumUsd(all.filter((d) => !d.back && !isReimbursement(d)).map((d) => d.amount).concat(notSplit));
  const sorted = (list: typeof all): BenefitLine[] => list.map((d): BenefitLine => ({ name: d.name, category: d.category, pretax: d.pretax, amount: d.amount, back: d.back, share: d.back || isReimbursement(d) ? null : shareOf(d.amount, benefitsTotal) }))
    .sort((x, y) => Number(x.back) - Number(y.back) || y.amount - x.amount || (x.name < y.name ? -1 : 1));
  const reimbursements = sorted(all.filter(isReimbursement));
  const benefits = sorted(all.filter((d) => !isReimbursement(d)));
  const named = sumUsd(all.filter((d) => isBenefit(d) && d.pretax).map((d) => d.amount));
  return { retirement, retirementTotal, reimbursements, benefits, benefitsTotal, notSplit, notSplitShare: shareOf(notSplit, benefitsTotal), benefitsOk: missing.length ? null : named === sumUsd(parts.map((x) => x.otherPretax)) };
}

/** the first day the paychecks are read from without a gap: January 1 of the earliest year in a row back from `year` with every pay date read (the first pay date where ADP's list starts in the middle of one); null when `year` itself is not */
export function payFirst(wf: WorkforceStore | null | undefined, year: string): string | null {
  const full = (y: string): boolean => { const pay = wf?.years.find((x) => x.year === y); return !!pay && allDatesRead(pay, wf?.statements ?? []); };
  if (!full(year)) return null;
  let y = Number(year);
  while (full(String(y - 1)) && !listStart(wf, String(y))) y -= 1;
  return listStart(wf, String(y)) ?? `${y}-01-01`;
}

/**
 * YTD: the year-to-date amounts of the newest statement of `year`; All: those of every year up to it; any other period:
 * the paychecks by pay date
 */
export function payView(wf: WorkforceStore | null | undefined, year: string, period: ScalePeriod = 'YTD', today: string = localToday()): PayView {
  const { from, to } = scaleRange(period, year, today);
  const ytd = period === 'YTD';
  const whole = ytd || period === 'All';
  const statements = wf?.statements ?? [];
  const oldestFirst = (wf?.years ?? []).filter((y) => (ytd ? y.year === year : y.year <= year)).sort((a, b) => (a.year < b.year ? -1 : 1));
  const checks = whole ? [] : statements.filter((s) => s.payDate >= from && s.payDate <= to).sort((a, b) => (a.payDate === b.payDate ? a.order - b.order : a.payDate < b.payDate ? -1 : 1));
  const parts = whole ? oldestFirst.map(ofYear) : checks.map(ofPaycheck);
  const payDates = whole ? parts.reduce((n, x) => n + x.dates, 0) : new Set(checks.map((s) => s.payDate)).size;
  const pay = ytd ? oldestFirst[0] ?? null : parts.length ? sumPay(year, parts, payDates, wf!.at) : null;

  const touched = whole ? [] : oldestFirst.filter((y) => y.year >= from.slice(0, 4));
  const read = touched.reduce((n, y) => n + Math.min(y.payDates, datesRead(statements, y.year)), 0);
  const of = touched.reduce((n, y) => n + y.payDates, 0);
  const head = { year, period, from, to, payDates, listFrom: ytd ? listStart(wf, year) : null, unread: read < of ? { read, of } : null, w2: ytd ? (wf?.w2 ?? []).filter((w) => w.year === year) : [] };
  if (!pay) return { ...head, pay, wages: [], taxes: [], taxTotal: 0, adpTaxTotal: 0, retirement: [], retirementTotal: 0, reimbursements: [], benefits: [], benefitsTotal: 0, notSplit: 0, notSplitShare: 0, benefitsOk: null, extra: [], periodsOk: null };

  const extra = ytd ? (['federalTax', 'stateTax'] as const).map((key) => extraWithholding(pay, statements, key)).filter((x) => x.kind === 'reading' || x.amount !== 0 || (x.kind === 'pdf' && x.known < x.statements)) : [];
  const shown = TAX_LINES.filter((l) => l.always || pay[l.key] !== 0);
  const taxTotal = sumUsd(shown.map((l) => pay[l.key]));
  const taxes = shown.map((l) => {
    const names = taxNamesOf(pay.taxes, l.key);
    const share = shareOf(pay[l.key], taxTotal);
    return { key: l.key, amount: pay[l.key], names, share, lines: names.map((name) => ({ name, amount: pay.taxes[name]! })), extra: extra.find((x) => x.key === l.key && x.kind !== 'exact' && x.amount !== 0) ?? null };
  });
  return {
    ...head,
    pay,
    wages: [
      { key: 'wages', amount: pay.wages },
      { key: 'federalWages', amount: federalWages(pay) },
      { key: 'njWages', amount: njWages(pay) },
    ],
    taxes,
    taxTotal,
    adpTaxTotal: sumUsd(Object.keys(pay.taxes).map((name) => pay.taxes[name]!)),
    ...deductionGroups(parts),
    extra,
    periodsOk: ytd && !head.listFrom && allDatesRead(pay, statements) ? periodsAddUp(pay, statements) : null,
  };
}

/** the federal wages of the year so far, like W-2 box 1: gross - pre-tax 401(k) - other pre-tax, from cents */
export const federalWages = (pay: Pick<PayYear, 'wages' | 'pretax401k' | 'otherPretax'>): number => (cents(pay.wages) - cents(pay.pretax401k) - cents(pay.otherPretax)) / 100;
/** the New Jersey wages of the year so far, like W-2 box 16: gross - pre-tax 401(k) (New Jersey taxes the other pre-tax money) */
export const njWages = (pay: Pick<PayYear, 'wages' | 'pretax401k'>): number => (cents(pay.wages) - cents(pay.pretax401k)) / 100;
