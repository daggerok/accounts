/// <reference lib="esnext" />
// The additional withholding of a year (owner 2026-12-23: "i setupped manually doring the year few times some additional
// withholdings ... do good breakdown"). A tax line of its own is exact. ADP mostly folds the extra amount into the income
// tax line, so without such a line the paychecks of the year are compared: those with the same taxable pay should have the
// same income tax, the lowest of them is the usual one and what is above it is additional. Pure: ui/PayTaxes.tsx draws it
import { EXTRA_NAME, type PayStatement, type PayYear } from '../../shared/adp/workforce';
import { sumUsd, taxNamesOf } from './pay-taxes';

export type IncomeTaxKey = 'federalTax' | 'stateTax';
/** neighbouring paychecks with the same additional amount */
export interface ExtraRun { from: string; to: string; n: number; each: number; total: number }
export interface ExtraView {
  key: IncomeTaxKey;
  kind: 'exact' | 'estimate' | 'reading' | 'none'; // reading: not every pay date is read; none: no two paychecks to compare
  amount: number;
  names: string[]; // the ADP lines of an exact amount
  runs: ExtraRun[];
  compared: number; // statements
  notCompared: number;
  read: number; // pay dates read, of all of the year
  of: number;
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
  const view: ExtraView = { key, kind: 'reading', amount: 0, names, runs: [], compared: 0, notCompared: 0, read: datesRead(statements, pay.year), of: pay.payDates };
  if (names.length) return { ...view, kind: 'exact', amount: sumUsd(names.map((name) => pay.taxes[name]!)) };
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
  let run: ExtraRun | null = null;
  const runs: ExtraRun[] = [];
  let compared = 0;
  rows.forEach(({ day, base, tax, usable }) => {
    const group = usable ? groups.get(base)! : [];
    if (group.length < 2) { run = null; return; }
    compared += 1;
    const each = sumUsd([tax, -Math.min(...group)]);
    if (run && run.each === each) {
      run.to = day;
      run.n += 1;
      run.total = sumUsd([run.total, each]);
    } else {
      run = { from: day, to: day, n: 1, each, total: each };
      runs.push(run);
    }
  });
  const found = runs.filter((r) => r.each !== 0);
  return { ...view, kind: compared ? 'estimate' : 'none', amount: sumUsd(found.map((r) => r.total)), runs: found, compared, notCompared: rows.length - compared };
}

/** the statements of the year add up to its YTD amounts: the gross and every tax line, to the cent */
export function periodsAddUp(pay: PayYear, statements: readonly PayStatement[]): boolean {
  const all = statementsOfYear(statements, pay.year);
  const names = new Set(Object.keys(pay.taxes).concat(...all.map((s) => Object.keys(s.taxes))));
  return sumUsd(all.map((s) => s.gross)) === sumUsd([pay.wages])
    && Array.from(names).every((name) => sumUsd(all.map((s) => s.taxes[name] ?? 0)) === sumUsd([pay.taxes[name] ?? 0]));
}
