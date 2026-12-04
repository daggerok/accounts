/// <reference lib="esnext" />
// The ADP Workforce pay under the scope tree (the plan, 2026-12-03: "All -> ADP -> ADP Workforce: salary, taxes,
// statements, tax forms"; "only ADP Workforce -> only salary and taxes pages"): the Work leaf of the strip stands while the
// Workforce read has a pay year or a W-2, and the Taxes page shows the pay of its year (the household the tax estimate
// starts from) whenever the Work leaf is shown. Pure: ui/PayTaxes.tsx draws it
import type { PayYear, W2, WorkforceStore } from '../../shared/adp/workforce';

/** the Workforce read has something to show: the Work leaf of the strip */
export const hasPay = (wf: WorkforceStore | null | undefined): boolean => !!wf && (wf.years.length > 0 || wf.w2.length > 0);

/** the years of the pay statements and the W-2s, the newest first, each once */
export const payYears = (wf: WorkforceStore | null | undefined): string[] =>
  wf ? Array.from(new Set(wf.years.map((y) => y.year).concat(wf.w2.map((w) => w.year)))).filter(Boolean).sort().reverse() : [];

const cents = (n: number): number => Math.round(n * 100);
/** a sum of dollars from whole cents, so the total of the lines is exactly the lines (no float drift) */
export const sumUsd = (xs: readonly number[]): number => xs.reduce((s, x) => s + cents(x), 0) / 100;

/** the money lines of a pay year, in the order of a pay statement */
export type PayKey = 'wages' | 'pretax401k' | 'roth401k' | 'otherPretax';
export const PAY_KEYS: readonly PayKey[] = ['wages', 'pretax401k', 'roth401k', 'otherPretax'];

/** what the pay card shows for a year: the money lines, every tax withheld (the largest first) and their total, the W-2s */
export interface PayView { year: string; pay: PayYear | null; money: Array<{ key: PayKey; amount: number }>; taxes: Array<{ name: string; amount: number }>; taxTotal: number; w2: W2[] }

export function payView(wf: WorkforceStore | null | undefined, year: string): PayView {
  const pay = wf?.years.find((y) => y.year === year) ?? null;
  const taxes = pay ? Object.keys(pay.taxes).map((name) => ({ name, amount: pay.taxes[name]! })).filter((x) => x.amount !== 0).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name)) : [];
  return {
    year,
    pay,
    money: pay ? PAY_KEYS.map((key) => ({ key, amount: pay[key] })) : [],
    taxes,
    taxTotal: sumUsd(taxes.map((x) => x.amount)),
    w2: (wf?.w2 ?? []).filter((w) => w.year === year),
  };
}
