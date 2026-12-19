/// <reference lib="esnext" />
import type { Account } from '../../shared/model';
import type { RealizedStore } from '../../shared/realized';

// What decides the Closed page (owner 2026-12-19: a page of the closed positions, before Interest): which Fidelity
// accounts have a closed position in the realized store (shared/realized.ts) and which years the shown ones have. Pure:
// app/pages.ts shows the tab by the first, ui/Closed.tsx draws the year choice from the second. A closed position of a
// sheltered account counts too (unlike Taxes, which only taxable accounts get)

/** the numbers of the accounts with at least one closed position in any stored year */
export function closedAccounts(store: RealizedStore | null): Set<string> {
  const out = new Set<string>();
  if (!store) return out;
  Object.values(store.years).forEach((accounts) => {
    Object.entries(accounts).forEach(([number, a]) => { if (a.positions.length > 0) out.add(number); });
  });
  return out;
}

/** the years in which a shown account has a closed position, the newest first */
export function closedYears(store: RealizedStore | null, accounts: readonly Account[]): string[] {
  if (!store) return [];
  const shown = new Set(accounts.map((a) => a.number));
  return Object.keys(store.years)
    .filter((y) => Object.entries(store.years[y]!).some(([number, a]) => shown.has(number) && a.positions.length > 0))
    .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
}
