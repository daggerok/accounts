/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import { sliceName } from './derive';
import { typeName } from './summary';

// The Categories page (owner 2026-12-21, after Snowball's Categories): the held positions grouped by one cut, a row per
// category with its value, what was invested in it, the gain and its share of the whole. Pure: ui/Categories.tsx draws it

/** the cuts of the Change button: the sector of a security, or its security type (ETF, Equity, ...) */
export const CUTS = ['sector', 'type'] as const;
export type Cut = (typeof CUTS)[number];

const BY: Record<Cut, (p: Position) => string | undefined> = { sector: (p) => p.sector, type: (p) => typeName(p.securityType) };

/** `invested`: the cost basis of the category (cash is its own money, so invested = value); `gain` is null while no position of it has a cost basis */
export interface CategoryRow { name: string; value: number; invested: number; gain: number | null; gainPct: number | null; pct: number }

/** the categories of the positions by a cut, largest value first; cash is its own category, pending lines are left out */
export function categories(ps: readonly Position[], cut: Cut): CategoryRow[] {
  const by = BY[cut];
  const m = new Map<string, { value: number; invested: number; costed: number }>();
  ps.forEach((p) => {
    const name = sliceName(p, by);
    if (!name) return;
    const value = p.currentValue ?? 0;
    const row = m.get(name) ?? { value: 0, invested: 0, costed: 0 };
    row.value += value;
    // a position with no cost basis adds nothing to invested and stays out of the gain, so it never shows as pure profit
    const cost = p.kind === 'core' ? value : p.costBasisTotal;
    if (cost !== undefined) { row.invested += cost; row.costed += value; }
    m.set(name, row);
  });
  const total = Array.from(m.values()).reduce((s, r) => s + r.value, 0);
  return Array.from(m, ([name, r]): CategoryRow => {
    const gain = r.costed > 0 ? r.costed - r.invested : null;
    return { name, value: r.value, invested: r.invested, gain, gainPct: gain !== null && r.invested > 0 ? (gain / r.invested) * 100 : null, pct: total > 0 ? (r.value / total) * 100 : 0 };
  }).sort((a, b) => b.value - a.value);
}

const cell = (v: string | number): string => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const two = (n: number | null): string | number => (n === null ? '' : Math.round(n * 100) / 100);

/** the file of the Export button: the columns of the table, one line a category */
export function categoriesCsv(rows: readonly CategoryRow[]): string {
  const head = ['Name', 'Value', 'Invested', 'Gain', 'Gain %', 'Allocation %'];
  const lines = rows.map((r) => [r.name, two(r.value), two(r.invested), two(r.gain), two(r.gainPct), two(r.pct)]);
  return [head, ...lines].map((l) => l.map(cell).join(',')).join('\n') + '\n';
}
export const categoriesFile = (cut: Cut, today: string): string => `accounts-categories-${cut}-${today}.csv`;
