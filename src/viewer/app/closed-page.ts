/// <reference lib="esnext" />
import type { RealizedStore } from '../../shared/realized';

// What decides the Closed page (owner 2026-12-19: a page of the closed positions, before Interest): which Fidelity
// accounts have a closed position in the realized store (shared/realized.ts). Pure: app/pages.ts shows the tab by it. A
// closed position of a sheltered account counts too (unlike Taxes, which only taxable accounts get)

/** the numbers of the accounts with at least one closed position in any stored year */
export function closedAccounts(store: RealizedStore | null): Set<string> {
  const out = new Set<string>();
  if (!store) return out;
  Object.values(store.years).forEach((accounts) => {
    Object.entries(accounts).forEach(([number, a]) => { if (a.positions.length > 0) out.add(number); });
  });
  return out;
}
