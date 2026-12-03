/// <reference lib="esnext" />
import { createStore } from '../../shared/store';
import { DEFAULT_HOUSEHOLD, type Household } from './taxes';

// The household of the Fidelity Taxes page, set in ⚙️ Settings -> Taxes (owner 2026-12-03: gross wages, two children
// counted for New Jersey only, the standard deduction): kept in this browser under `accounts.taxes` and carried by
// Export and Import with the other settings. One filing status and one state for now, so those two are never read back
// from storage; every other field that is not a usable number falls back to its default alone
export const HOUSEHOLD_KEY = 'accounts.taxes';
export const MAX_DEPENDENTS = 20;

const money = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback);

/** the stored text back to a household: nothing stored, junk or a field out of range = the default of that field */
export function parseHousehold(raw: string | null | undefined): Household {
  let p: Record<string, unknown> = {};
  try {
    const json: unknown = raw ? JSON.parse(raw) : {};
    if (json && typeof json === 'object' && !Array.isArray(json)) p = json as Record<string, unknown>;
  } catch { /* junk: the defaults */ }
  const d = DEFAULT_HOUSEHOLD;
  const deps = p.njDependents;
  const ded = (p.deduction ?? {}) as { kind?: unknown; amount?: unknown };
  const itemized = ded.kind === 'itemized' && typeof ded.amount === 'number' && Number.isFinite(ded.amount) && ded.amount >= 0;
  return {
    filing: 'mfj',
    state: 'NJ',
    grossWages: money(p.grossWages, d.grossWages),
    pretax401k: money(p.pretax401k, d.pretax401k),
    otherPretax: money(p.otherPretax, d.otherPretax),
    njDependents: typeof deps === 'number' && Number.isInteger(deps) && deps >= 0 && deps <= MAX_DEPENDENTS ? deps : d.njDependents,
    deduction: itemized ? { kind: 'itemized', amount: ded.amount as number } : { kind: 'standard' },
  };
}

/** a typed amount ("125,000", "$1 500.50") as a number of 0 or more; anything else null */
export function parseAmount(text: string): number | null {
  const s = text.replace(/[$,\s]/g, '');
  if (!/^\d*\.?\d+$/.test(s) && !/^\d+\.$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

const storage = (): Storage | undefined => { try { return globalThis.localStorage; } catch { return undefined; } };
const read = (): Household => { try { return parseHousehold(storage()?.getItem(HOUSEHOLD_KEY)); } catch { return DEFAULT_HOUSEHOLD; } };
export const household = createStore<Household>(read());

/** one or more fields changed: checked like a stored copy, shown at once and kept */
export function saveHousehold(patch: Partial<Omit<Household, 'filing' | 'state'>>, to: Pick<Storage, 'setItem'> | undefined = storage()): Household {
  const next = parseHousehold(JSON.stringify({ ...household.get(), ...patch }));
  household.set(next);
  try { to?.setItem(HOUSEHOLD_KEY, JSON.stringify(next)); } catch { /* private window */ }
  return next;
}
