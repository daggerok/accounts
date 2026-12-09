/// <reference lib="esnext" />
// How old the shown data is (review FT3 and FT4, 2026-12-08): "As of" is when the script last READ the numbers, "checked"
// when it last looked at them, written or found unchanged (fidelity_updates checked_at, a heartbeat at most once an hour).
// A check older than a day means the script has stopped, not that nothing changed. An account whose positions were read
// more than a day before the newest read (another login, one account chosen on the site) is marked on its chip
import type { Dataset } from '../../shared/model';
import type { DataSet } from '../../shared/sheets/sync';

export const LATE_MS = 24 * 3600_000;

/** the sets each source of the As of line writes on every read: their newest checked_at is the source's check */
export const CHECK_SETS: Record<'fidelity' | 'adp' | 'workforce', readonly DataSet[]> = {
  fidelity: ['summary', 'positions'],
  adp: ['adp'],
  workforce: ['workforce'],
};

/** the newest checked time of these sets, undefined when the sheet has none (an older script) */
export function checkedOf(checked: Partial<Record<DataSet, string>>, sets: readonly DataSet[]): string | undefined {
  const times = sets.map((s) => checked[s]).filter((x): x is string => !!x);
  return times.length ? times.reduce((m, x) => (x > m ? x : m)) : undefined;
}

/** more than a day before `now` (a time that does not parse is not late) */
export const isLate = (iso: string, now: number): boolean => now - Date.parse(iso) > LATE_MS;

/**
 * Account number -> the read time of its positions, for each account more than a day behind the dataset's newest read.
 * An account's time is the newest of its positions' asOf, else its own asOf; positions from a copy without asOf say nothing
 */
export function behindAccounts(ds: Pick<Dataset, 'builtAt' | 'accounts' | 'positions'>): Map<string, string> {
  const newest = Date.parse(ds.builtAt);
  const read = new Map<string, string>();
  ds.positions.forEach((p) => { if (p.asOf && (!read.has(p.account) || p.asOf > read.get(p.account)!)) read.set(p.account, p.asOf); });
  const out = new Map<string, string>();
  ds.accounts.forEach((a) => {
    const at = read.get(a.number) ?? (ds.positions.some((p) => p.account === a.number) ? undefined : a.asOf);
    if (at && newest - Date.parse(at) > LATE_MS) out.set(a.number, at);
  });
  return out;
}
