/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import { sectorName, securities, sliceName } from './derive';
import { yieldFigures } from './div-analytics';
import { typeName } from './summary';

// The Categories page (owner 2026-12-21, after Snowball's Categories): the held positions grouped by one cut, a row per
// category with its value, what was invested in it, the gain and its share of the whole. Pure: ui/Categories.tsx draws it

/** the cuts of the Change button: the sector of a security, or its security type (ETF, Equity, ...) */
export const CUTS = ['sector', 'type'] as const;
export type Cut = (typeof CUTS)[number];

const BY: Record<Cut, (p: Position) => string | undefined> = { sector: sectorName, type: (p) => typeName(p.securityType) };

/** `invested`: the cost basis of the category (cash is its own money, so invested = value); `gain` is null while no position of it has a cost basis */
export interface CategoryRow { name: string; value: number; invested: number; gain: number | null; gainPct: number | null; pct: number; income: number | null; incomeShare: number | null }

/**
 * The annual dividends of some positions and their share of `total`, the income of all the shown ones. The number is the Yield
 * card's own (yieldFigures); null, never 0, while no security of them has an estimate (cash is not a security, so it has none)
 */
export function incomeOf(ps: readonly Position[], total: number): { income: number | null; incomeShare: number | null } {
  const known = securities([...ps]).some((p) => p.estAnnualIncome !== undefined);
  const income = known ? yieldFigures(ps).income : null;
  return { income, incomeShare: income !== null && total > 0 ? (income / total) * 100 : null };
}

interface Sum { value: number; invested: number; costed: number; lines: Position[] }

/** adds a position to a sum: a position with no cost basis adds nothing to invested and stays out of the gain, so it never shows as pure profit */
function add(sum: Sum, p: Position): void {
  const value = p.currentValue ?? 0;
  sum.lines.push(p);
  sum.value += value;
  const cost = p.kind === 'core' ? value : p.costBasisTotal;
  if (cost !== undefined) { sum.invested += cost; sum.costed += value; }
}

function figures(s: Sum, total: number, income: number) {
  const gain = s.costed > 0 ? s.costed - s.invested : null;
  return { value: s.value, invested: s.invested, gain, gainPct: gain !== null && s.invested > 0 ? (gain / s.invested) * 100 : null, pct: total > 0 ? (s.value / total) * 100 : 0, ...incomeOf(s.lines, income) };
}

/** the categories of the positions by a cut, largest value first; cash is its own category, pending lines are left out */
export function categories(ps: readonly Position[], cut: Cut): CategoryRow[] {
  const by = BY[cut];
  const m = new Map<string, Sum>();
  ps.forEach((p) => {
    const name = sliceName(p, by);
    if (!name) return;
    const sum = m.get(name) ?? { value: 0, invested: 0, costed: 0, lines: [] };
    add(sum, p);
    m.set(name, sum);
  });
  const total = Array.from(m.values()).reduce((s, r) => s + r.value, 0);
  const income = yieldFigures(ps).income;
  return Array.from(m, ([name, r]): CategoryRow => ({ name, ...figures(r, total, income) })).sort((a, b) => b.value - a.value);
}

/** a security inside a category: its lines of all the shown accounts added up; `pct` is its share of the category, `incomeShare` of the income of all the shown ones */
export interface MemberRow extends Omit<CategoryRow, 'name'> { symbol: string; description: string; quantity: number | null }

/** the securities of one category by a cut, largest value first (the same symbol in two accounts is one row) */
export function members(ps: readonly Position[], cut: Cut, name: string): MemberRow[] {
  const by = BY[cut];
  const m = new Map<string, { sum: Sum; description: string; quantity: number | null }>();
  ps.filter((p) => sliceName(p, by) === name).forEach((p) => {
    const row = m.get(p.symbol) ?? { sum: { value: 0, invested: 0, costed: 0, lines: [] }, description: p.description, quantity: null };
    add(row.sum, p);
    if (p.quantity !== undefined) row.quantity = (row.quantity ?? 0) + p.quantity;
    m.set(p.symbol, row);
  });
  const total = Array.from(m.values()).reduce((s, r) => s + r.sum.value, 0);
  const income = yieldFigures(ps).income;
  return Array.from(m, ([symbol, r]): MemberRow => ({ symbol, description: r.description, quantity: r.quantity, ...figures(r.sum, total, income) })).sort((a, b) => b.value - a.value);
}

/** the category the page shows opened: the saved one while the cut still has it, else none (the list) */
export const pickOpen = (rows: readonly { name: string }[], saved: string | undefined): string | undefined => rows.find((r) => r.name === saved)?.name;

export const cell = (v: string | number): string => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
export const two = (n: number | null): string | number => (n === null ? '' : Math.round(n * 100) / 100);

/** the file of the Export button: the columns of the table, one line a category */
export function categoriesCsv(rows: readonly CategoryRow[]): string {
  const head = ['Name', 'Value', 'Invested', 'Gain', 'Gain %', 'Allocation %', 'Annual dividends', 'Income share %'];
  const lines = rows.map((r) => [r.name, two(r.value), two(r.invested), two(r.gain), two(r.gainPct), two(r.pct), two(r.income), two(r.incomeShare)]);
  return [head, ...lines].map((l) => l.map(cell).join(',')).join('\n') + '\n';
}
export const categoriesFile = (cut: Cut, today: string): string => `accounts-categories-${cut}-${today}.csv`;

export function membersCsv(rows: readonly MemberRow[]): string {
  const head = ['Symbol', 'Name', 'Shares', 'Value', 'Invested', 'Gain', 'Gain %', 'Allocation %', 'Annual dividends', 'Income share %'];
  const lines = rows.map((r) => [r.symbol, r.description, r.quantity ?? '', two(r.value), two(r.invested), two(r.gain), two(r.gainPct), two(r.pct), two(r.income), two(r.incomeShare)]);
  return [head, ...lines].map((l) => l.map(cell).join(',')).join('\n') + '\n';
}
/** a name as a word of a file or of an address: lower case, anything else a single dash */
export const slugOf = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const membersFile = (cut: Cut, name: string, today: string): string => `accounts-categories-${cut}-${slugOf(name)}-${today}.csv`;
