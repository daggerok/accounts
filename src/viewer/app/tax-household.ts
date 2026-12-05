/// <reference lib="esnext" />
import { createStore } from '../../shared/store';
import type { PayYear } from '../../shared/adp/workforce';
import { DEFAULT_HOUSEHOLD, type Household } from './taxes';

// The household of the Fidelity Taxes page, set in ⚙️ Settings -> Taxes (owner 2026-12-03: gross wages, two children
// counted for New Jersey only, the standard deduction): kept in this browser under `accounts.taxes` and carried by
// Export and Import with the other settings. One filing status and one state for now, so those two are never read back
// from storage; every other field that is not a usable number falls back to its default alone
export const HOUSEHOLD_KEY = 'accounts.taxes';
export const MAX_DEPENDENTS = 20;

// The ADP pay statements fill three of the amounts (owner 2026-12-05): each one shows the ADP number of the tax year
// unless the owner typed his own, which wins until "use ADP" brings the ADP number back. The household's 125,000 was
// both of them; the spouse's wages are not in ADP, so they have a line of their own, and the household's wages are the
// gross wages plus that line
export type AdpField = 'grossWages' | 'pretax401k' | 'otherPretax';
export const ADP_FIELDS: readonly AdpField[] = ['grossWages', 'pretax401k', 'otherPretax'];
/**
 * what Settings -> Taxes keeps: the household, the other household wages, which ADP amounts the owner typed and the
 * children under 17 the federal child tax credit counts in the Total Tax Summary (F20; not what the investments add, so
 * the Fidelity Taxes cards never read it). A copy kept before it had the field counts the New Jersey dependents
 */
export interface HouseholdSettings extends Household { otherWages: number; typed: AdpField[]; children: number }
export const DEFAULT_SETTINGS: HouseholdSettings = { ...DEFAULT_HOUSEHOLD, otherWages: 0, typed: [], children: DEFAULT_HOUSEHOLD.njDependents };

const money = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback);

/**
 * the stored text back to the settings: nothing stored, junk or a field out of range = the default of that field. A copy
 * kept before the ADP amounts (no `typed`) counts an amount as typed when it is not its default: the 125,000 estimate
 * gives way to the ADP wages, a number the owner changed stays
 */
export function parseHousehold(raw: string | null | undefined): HouseholdSettings {
  let p: Record<string, unknown> = {};
  try {
    const json: unknown = raw ? JSON.parse(raw) : {};
    if (json && typeof json === 'object' && !Array.isArray(json)) p = json as Record<string, unknown>;
  } catch { /* junk: the defaults */ }
  const d = DEFAULT_HOUSEHOLD;
  const deps = p.njDependents;
  const count = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_DEPENDENTS;
  const njDependents = count(deps) ? deps : d.njDependents;
  const ded = (p.deduction ?? {}) as { kind?: unknown; amount?: unknown };
  const itemized = ded.kind === 'itemized' && typeof ded.amount === 'number' && Number.isFinite(ded.amount) && ded.amount >= 0;
  const amounts = { grossWages: money(p.grossWages, d.grossWages), pretax401k: money(p.pretax401k, d.pretax401k), otherPretax: money(p.otherPretax, d.otherPretax) };
  const typed = Array.isArray(p.typed)
    ? ADP_FIELDS.filter((f) => (p.typed as unknown[]).indexOf(f) >= 0)
    : ADP_FIELDS.filter((f) => amounts[f] !== d[f]);
  return {
    filing: 'mfj',
    state: 'NJ',
    ...amounts,
    njDependents,
    deduction: itemized ? { kind: 'itemized', amount: ded.amount as number } : { kind: 'standard' },
    otherWages: money(p.otherWages, 0),
    typed,
    children: count(p.children) ? p.children : njDependents,
  };
}

/** where an amount of Settings -> Taxes comes from: the ADP pay statements, the owner's own number, or the default */
export type AmountSource = 'adp' | 'typed' | 'default';
export interface HouseholdView {
  household: Household; // what the tax math counts: the household's wages = gross wages + other household wages
  amounts: Record<AdpField, number>; // what the three boxes show
  source: Record<AdpField, AmountSource>;
  adp: Record<AdpField, number> | null; // the ADP numbers of the year, when there are any
}
const adpAmounts = (pay: PayYear): Record<AdpField, number> => ({ grossWages: pay.wages, pretax401k: pay.pretax401k, otherPretax: pay.otherPretax });

/** the settings with the ADP pay of the tax year (or none): a typed amount wins, else ADP, else the stored default */
export function householdFor(s: HouseholdSettings, pay: PayYear | null): HouseholdView {
  const adp = pay ? adpAmounts(pay) : null;
  const amounts = { grossWages: s.grossWages, pretax401k: s.pretax401k, otherPretax: s.otherPretax };
  const source: Record<AdpField, AmountSource> = { grossWages: 'default', pretax401k: 'default', otherPretax: 'default' };
  ADP_FIELDS.forEach((f) => {
    if (s.typed.indexOf(f) >= 0) source[f] = 'typed';
    else if (adp) { amounts[f] = adp[f]; source[f] = 'adp'; }
  });
  const household: Household = { filing: s.filing, state: s.state, grossWages: amounts.grossWages + s.otherWages, pretax401k: amounts.pretax401k, otherPretax: amounts.otherPretax, njDependents: s.njDependents, deduction: s.deduction };
  return { household, amounts, source, adp };
}

/** a typed amount ("125,000", "$1 500.50") as a number of 0 or more; anything else null */
export function parseAmount(text: string): number | null {
  const s = text.replace(/[$,\s]/g, '');
  if (!/^\d*\.?\d+$/.test(s) && !/^\d+\.$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

const storage = (): Storage | undefined => { try { return globalThis.localStorage; } catch { return undefined; } };
const read = (): HouseholdSettings => { try { return parseHousehold(storage()?.getItem(HOUSEHOLD_KEY)); } catch { return DEFAULT_SETTINGS; } };
export const household = createStore<HouseholdSettings>(read());

/** one or more fields changed: checked like a stored copy, shown at once and kept */
export function saveHousehold(patch: Partial<Omit<HouseholdSettings, 'filing' | 'state'>>, to: Pick<Storage, 'setItem'> | undefined = storage()): HouseholdSettings {
  const next = parseHousehold(JSON.stringify({ ...household.get(), ...patch }));
  household.set(next);
  try { to?.setItem(HOUSEHOLD_KEY, JSON.stringify(next)); } catch { /* private window */ }
  return next;
}

/** the tax year Settings -> Taxes shows ADP's numbers of: the Taxes page's year, else the newest year of the pay */
export const settingsYear = (pageYear: string, payYears: readonly string[]): string => pageYear || payYears.slice().sort().reverse()[0] || '';

/** the settings after the owner typed an ADP amount: his number, and it wins over ADP from now on */
export const typedAmount = (s: HouseholdSettings, f: AdpField, n: number): Partial<HouseholdSettings> => ({ [f]: n, typed: s.typed.indexOf(f) >= 0 ? s.typed : s.typed.concat(f) });
/** "use ADP": the ADP number shows again; the stored amount goes back to its default for a year without ADP pay */
export const adpAmount = (s: HouseholdSettings, f: AdpField): Partial<HouseholdSettings> => ({ [f]: DEFAULT_HOUSEHOLD[f], typed: s.typed.filter((x) => x !== f) });
