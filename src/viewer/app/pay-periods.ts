/// <reference lib="esnext" />
// The additional withholding of a year (owner 2026-12-23: "i setupped manually doring the year few times some additional
// withholdings ... do good breakdown"). ADP mostly folds the extra amount into the income tax line, so it is a part of that
// tax and never added to it. Three sources, the first that says something: a tax line of its own; the PDF of each pay
// statement, which names the amount (owner 2026-12-26: shown also when it never changed); an estimate, the paychecks of the
// year compared: those with the same taxable pay should have the same income tax, the lowest of them is the usual one and
// what is above it is additional. Pure: ui/PayTaxes.tsx draws it
import { EXTRA_NAME, type PayStatement, type PayYear, type WorkforceStore } from '../../shared/adp/workforce';
import { sumUsd, taxNamesOf } from './pay-taxes';

export type IncomeTaxKey = 'federalTax' | 'stateTax';
/** neighbouring paychecks with the same additional amount */
export interface ExtraRun { from: string; to: string; n: number; each: number; total: number }
export interface ExtraView {
  key: IncomeTaxKey;
  kind: 'exact' | 'pdf' | 'estimate' | 'reading' | 'none'; // exact: an ADP line of its own; pdf: from the PDFs; reading: not every pay date is read; none: no two paychecks to compare
  amount: number;
  names: string[]; // the ADP lines of an exact amount
  runs: ExtraRun[];
  compared: number; // statements
  notCompared: number;
  read: number; // pay dates read, of all of the year
  of: number;
  known: number; // pdf: the pay statements whose PDF names the amount (0 too), of `statements` of the year
  statements: number;
}

/** the statements of a year, the oldest first */
export const statementsOfYear = (statements: readonly PayStatement[], year: string): PayStatement[] =>
  statements.filter((s) => s.payDate.startsWith(`${year}-`)).sort((a, b) => (a.payDate === b.payDate ? a.order - b.order : a.payDate < b.payDate ? -1 : 1));

/** how many pay dates of the year have a statement read */
export const datesRead = (statements: readonly PayStatement[], year: string): number => new Set(statementsOfYear(statements, year).map((s) => s.payDate)).size;
/** a statement of every pay date of the year is read */
export const allDatesRead = (pay: PayYear, statements: readonly PayStatement[]): boolean => datesRead(statements, pay.year) >= pay.payDates;

/** the taxable pay of a paycheck: New Jersey taxes the other pre-tax money (pay-taxes.ts njWages) */
const baseOf = (s: PayStatement, key: IncomeTaxKey): number => sumUsd([s.gross, -s.pretax401k, key === 'federalTax' ? -s.otherPretax : 0]);
const taxOf = (s: PayStatement, key: IncomeTaxKey): number => sumUsd(taxNamesOf(s.taxes, key).map((name) => s.taxes[name]!));

export function extraWithholding(pay: PayYear, statements: readonly PayStatement[], key: IncomeTaxKey): ExtraView {
  const names = taxNamesOf(pay.taxes, key).filter((name) => EXTRA_NAME.test(name));
  const all = statementsOfYear(statements, pay.year);
  const view: ExtraView = { key, kind: 'reading', amount: 0, names, runs: [], compared: 0, notCompared: 0, read: datesRead(statements, pay.year), of: pay.payDates, known: 0, statements: all.length + Math.max(0, pay.payDates - datesRead(statements, pay.year)) };
  if (names.length) return { ...view, kind: 'exact', amount: sumUsd(names.map((name) => pay.taxes[name]!)) };
  const slips = all.map((s) => ({ day: s.payDate, each: slipExtra(s, key) }));
  const known = slips.filter((s) => s.each !== undefined).length;
  if (known) {
    const runs = runsOf(slips);
    return { ...view, kind: 'pdf', amount: sumUsd(runs.map((r) => r.total)), runs, known };
  }
  if (!allDatesRead(pay, statements)) return view;
  // the income taxes of each taxable pay, to the whole dollar
  const groups = new Map<number, number[]>();
  const rows = all.map((s) => {
    const base = Math.round(baseOf(s, key));
    const tax = taxOf(s, key);
    const usable = base > 0 && tax > 0;
    if (usable) groups.set(base, (groups.get(base) ?? []).concat(tax));
    return { day: s.payDate, base, tax, usable };
  });
  const days = rows.map(({ day, base, tax, usable }) => {
    const group = usable ? groups.get(base)! : [];
    return { day, each: group.length < 2 ? undefined : sumUsd([tax, -Math.min(...group)]) };
  });
  const compared = days.filter((d) => d.each !== undefined).length;
  const found = runsOf(days);
  return { ...view, kind: compared ? 'estimate' : 'none', amount: sumUsd(found.map((r) => r.total)), runs: found, compared, notCompared: rows.length - compared };
}

/** the additional amount the PDF of a paycheck names, at most the income tax taken on it (a paycheck with no tax had none); undefined: not known */
function slipExtra(s: PayStatement, key: IncomeTaxKey): number | undefined {
  const asked = key === 'federalTax' ? s.federalExtra : s.stateExtra;
  return typeof asked === 'number' ? Math.min(asked, Math.max(0, taxOf(s, key))) : undefined;
}

/** neighbours with the same amount as one run; `each` undefined: not known, it ends a run; the runs of $0 are left out */
function runsOf(days: ReadonlyArray<{ day: string; each: number | undefined }>): ExtraRun[] {
  const runs: ExtraRun[] = [];
  let run: ExtraRun | null = null;
  days.forEach(({ day, each }) => {
    if (each === undefined) { run = null; return; }
    if (run && run.each === each) {
      run.to = day;
      run.n += 1;
      run.total = sumUsd([run.total, each]);
    } else {
      run = { from: day, to: day, n: 1, each, total: each };
      runs.push(run);
    }
  });
  return runs.filter((r) => r.each !== 0);
}

/**
 * The first pay date read of a year ADP's list starts in the middle of, or null: the oldest year only, its first paycheck
 * after January (every pay frequency has one in it) and its paychecks less than the year. Its single paychecks are not the whole year
 */
export function listStart(wf: WorkforceStore | null | undefined, year: string): string | null {
  const pay = wf?.years.find((y) => y.year === year);
  const first = statementsOfYear(wf?.statements ?? [], year)[0]?.payDate;
  if (!pay || !first || wf!.years.some((y) => y.year < year) || first <= `${year}-01-31`) return null;
  return allDatesRead(pay, wf!.statements!) && sumUsd(statementsOfYear(wf!.statements!, year).map((s) => s.gross)) < pay.wages ? first : null;
}

/** the statements of the year add up to its YTD amounts: the gross and every tax line, to the cent */
export function periodsAddUp(pay: PayYear, statements: readonly PayStatement[]): boolean {
  const all = statementsOfYear(statements, pay.year);
  const names = new Set(Object.keys(pay.taxes).concat(...all.map((s) => Object.keys(s.taxes))));
  return sumUsd(all.map((s) => s.gross)) === sumUsd([pay.wages])
    && Array.from(names).every((name) => sumUsd(all.map((s) => s.taxes[name] ?? 0)) === sumUsd([pay.taxes[name] ?? 0]));
}
