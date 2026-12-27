/// <reference lib="esnext" />
// The math of a Summary over several sources (the scope tree plan, owner 2026-12-03: "mathematically everything should be
// correct"; Fidelity first, then ADP mykplan; where data can be combined a Combined view, below it what cannot). Every
// dollar is summed from cents, every percent is worked out again from the summed dollars, never an average of percents;
// two different things are never summed (Fidelity's cost basis is the cost of the positions held, the 401k's is the money
// put in: the combined card shows Invested instead). Pure: the UI uses it once the 401k joins the tree
import type { Shelter } from '../../shared/tax';
import type { Slice } from './derive';
import { sumUsd } from './series';

const pctOf = (part: number, whole: number): number | null => (whole > 0 ? (part / whole) * 100 : null);

/** one source (or account) of the balance: `today` null where the source has no daily price (the 401k: priced once a day after the close) */
interface BalancePart { balance: number; invested: number; dividends: number; today: number | null }
export interface CombinedTotals { balance: number; invested: number; dividends: number; total: number; totalPct: number | null; growth: number; today: number; todayPct: number | null }

/**
 * The head of the combined Balance card: balance, money put in and dividends summed; Total return = balance - money put
 * in, its percent = Σ return / Σ put in; Growth = Total return - dividends; Today = Σ today of the sources that have one,
 * its percent over the balance before it (balance - today), the 401k's balance in that base
 */
export function combinedTotals(parts: readonly BalancePart[]): CombinedTotals {
  const balance = sumUsd(parts.map((p) => p.balance));
  const invested = sumUsd(parts.map((p) => p.invested));
  const dividends = sumUsd(parts.map((p) => p.dividends));
  const total = sumUsd([balance, -invested]);
  const today = sumUsd(parts.map((p) => p.today ?? 0));
  return { balance, invested, dividends, total, totalPct: pctOf(total, invested), growth: sumUsd([total, -dividends]), today, todayPct: pctOf(today, balance - today) };
}

/**
 * the owner's sub-levels of a result (2026-12-03): interest and dividends, realized, unrealized; `earnings` is the 401k's
 * one number, not split; `dividends` the all-time dividends of an account that are not told ordinary or qualified, and
 * `realized` what a total return holds beyond its income and its unrealized part (realized and other: fees, cash), where
 * the short and long split is not known
 */
export const PNL_KINDS = ['interest', 'dividends', 'ordinary', 'qualified', 'earnings', 'realized', 'shortTerm', 'longTerm', 'unrealized'] as const;
export type PnlKind = (typeof PNL_KINDS)[number];
/** a column of the table: Investment, Retirement, the 401k...; a kind the source does not have is left out (shown "--", counted as $0) */
export interface PnlColumn { id: string; kinds: Partial<Record<PnlKind, number>>; invested: number }
interface PnlByKind {
  rows: Array<{ kind: PnlKind; cells: Array<number | null>; total: number }>;
  columns: Array<{ id: string; total: number; invested: number; pct: number | null }>;
  total: number; invested: number; pct: number | null;
}

/**
 * Profit and loss by kind: the kinds as rows, the columns as given; the Total column = Σ of the row, the Total return row
 * = Σ of the column, Return % = the column's total ÷ its money put in, the last cell Σ return ÷ Σ put in
 */
export function pnlByKind(columns: readonly PnlColumn[]): PnlByKind {
  const rows = PNL_KINDS.map((kind) => {
    const cells = columns.map((c) => (c.kinds[kind] === undefined ? null : c.kinds[kind]!));
    return { kind, cells, total: sumUsd(cells.map((v) => v ?? 0)) };
  });
  const cols = columns.map((c, i) => { const total = sumUsd(rows.map((r) => r.cells[i] ?? 0)); return { id: c.id, total, invested: c.invested, pct: pctOf(total, c.invested) }; });
  const total = sumUsd(cols.map((c) => c.total));
  const invested = sumUsd(cols.map((c) => c.invested));
  return { rows, columns: cols, total, invested, pct: pctOf(total, invested) };
}

/** what a Fidelity account received in a window, by kind */
// `unmarked`: dividends of a taxable account Fidelity has not marked qualified or ordinary yet (app/income-tax.ts)
export interface Received { shelter: Shelter | null; interest: number; ordinary: number; qualified: number; unmarked?: number }
export interface IncomeReceived { total: number; taxable: number; qualified: number; ordinary: number; unmarked: number; taxFree: number; deferred: number; k401: number }

/**
 * Income received in one window (MTD, QTD, YTD) by how it is taxed: the dividends and interest paid into the shown Fidelity
 * accounts (taxable ones: qualified, and ordinary with the interest; Roth: tax-free; other retirement: tax-deferred) and
 * the 401k's dividends and earnings of the same window (not taxed while inside the plan). Only what was received is
 * combined: an expected payment needs the pay dates of positions, which only Fidelity has
 */
export function incomeReceived(fidelity: readonly Received[], k401 = 0): IncomeReceived {
  const all = (r: Received) => sumUsd([r.interest, r.ordinary, r.qualified, r.unmarked ?? 0]);
  const taxable = fidelity.filter((r) => !r.shelter);
  const qualified = sumUsd(taxable.map((r) => r.qualified));
  const ordinary = sumUsd(taxable.map((r) => sumUsd([r.ordinary, r.interest])));
  const taxFree = sumUsd(fidelity.filter((r) => r.shelter === 'free').map(all));
  const deferred = sumUsd(fidelity.filter((r) => r.shelter === 'deferred').map(all));
  const unmarked = sumUsd(taxable.map((r) => r.unmarked ?? 0));
  const taxableSum = sumUsd([qualified, ordinary, unmarked]);
  return { total: sumUsd([taxableSum, taxFree, deferred, k401]), taxable: taxableSum, qualified, ordinary, unmarked, taxFree, deferred, k401 };
}

/** an allocation of several sources: the dollars of a name summed, the percent of each from the summed dollars, the largest first; an empty slice left out */
export function slicesOf(pairs: ReadonlyArray<readonly [name: string, value: number, note?: string]>): Slice[] {
  const by = new Map<string, { name: string; cents: number; note?: string }>();
  pairs.forEach(([name, value, note]) => {
    const s = by.get(name) ?? { name, cents: 0 };
    s.cents += Math.round(value * 100);
    if (note && s.note === undefined) s.note = note;
    by.set(name, s);
  });
  const list = Array.from(by.values()).filter((s) => s.cents !== 0);
  const total = list.reduce((x, s) => x + s.cents, 0);
  return list.sort((a, b) => b.cents - a.cents).map((s) => ({ name: s.name, value: s.cents / 100, pct: total > 0 ? (s.cents / total) * 100 : 0, ...(s.note ? { note: s.note } : {}) }));
}

/** an amount cut by shares to the cent: the last part takes what the rounding left, so the parts add up to the amount */
export function cut(amount: number, shares: Readonly<Record<string, number>>): Array<[string, number]> {
  const keys = Object.keys(shares);
  const whole = keys.reduce((s, k) => s + shares[k]!, 0);
  const total = Math.round(amount * 100);
  let left = total;
  return keys.map((k, i) => {
    const c = i === keys.length - 1 ? left : whole > 0 ? Math.round((total * shares[k]!) / whole) : 0;
    left -= c;
    return [k, c / 100];
  });
}

/** the balances by how they are taxed later: the Fidelity accounts by shelter, the 401k by the money each of its sources put in */
interface TaxTreatmentInput { taxable: number; roth: number; deferred: number; k401?: { balance: number; invested: { roth: number; pretax: number; employer: number } } }
const TAX_TREATMENT_WORDS = { taxable: 'Taxable', free: 'Tax-free', deferred: 'Tax-deferred' };

/**
 * Tax treatment of the whole scope: taxable accounts; tax-free later = the Roth IRAs + the 401k's Roth part; taxed when
 * taken out = the other retirement accounts + the 401k's pre-tax and employer parts. The 401k's balance is cut the way
 * its own Tax allocation card cuts it: by the money each source put in, the last part takes the rounding
 */
export function taxTreatment(v: TaxTreatmentInput, words = TAX_TREATMENT_WORDS): Slice[] {
  const k = v.k401 ? Object.fromEntries(cut(v.k401.balance, v.k401.invested)) as Record<'roth' | 'pretax' | 'employer', number> : { roth: 0, pretax: 0, employer: 0 };
  return slicesOf([[words.taxable, v.taxable], [words.free, sumUsd([v.roth, k.roth])], [words.deferred, sumUsd([v.deferred, k.pretax, k.employer])]]);
}
