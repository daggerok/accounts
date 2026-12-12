/// <reference lib="esnext" />
// The Positions columns of the buy criteria and the level buttons of their filters (plan buy-scorecards A1). Pure.
// The plan listed a static CRITERIA_KEYS of criteriaVersion 1; the owner decided on 2026-12-11 that ids carrying a time
// window get renamed (criteriaVersion 2), so no id is written here: a column is `buy:` plus a field of the file, and the
// list of criteria comes from the `defs` of the file that was read
import type { CriteriaDef } from './criteria';

/** every buy column key starts with it; the rest is a field of the file */
export const BUY_PREFIX = 'buy:';
export const buyKey = (field: string): string => `${BUY_PREFIX}${field}`;
export const isBuyKey = (key: string): boolean => key.startsWith(BUY_PREFIX);
export const buyField = (key: string): string => key.slice(BUY_PREFIX.length);

/** the fixed fields of a row that are not criteria: the rank and the red flags (owner 2026-12-11), the active stops and tags */
export const RANK_FIELD = 'rank';
export const FLAG_COUNT_FIELD = 'redFlagCount';
export const FLAGS_FIELD = 'redFlags';
export const STOPS_FIELD = 'stops';
export const TAGS_FIELD = 'tags';
/** the sum and the judged count of a group: `<group>Sum`, `<group>Judged` */
export const sumField = (group: string): string => `${group}Sum`;
export const judgedField = (group: string): string => `${group}Judged`;

/** the groups of the definitions, in the order of their first criterion */
export const groupsOf = (defs: readonly CriteriaDef[]): string[] => Array.from(new Set(defs.map((d) => d.group)));

/** one criterion of the columns window's group: a criterion, a group sum, or one of the fixed fields */
export type BuyColumn =
  | { kind: 'criterion'; key: string; field: string; def: CriteriaDef }
  | { kind: 'sum'; key: string; field: string; group: string }
  | { kind: 'fixed'; key: string; field: string };

/** the columns of a set of definitions: every criterion, then the group sums, then rank, red flags, stops, tags */
export function buyColumns(defs: readonly CriteriaDef[]): BuyColumn[] {
  if (!defs.length) return [];
  const seen = new Set<string>();
  const out: BuyColumn[] = [];
  defs.forEach((def) => { if (!seen.has(def.id)) { seen.add(def.id); out.push({ kind: 'criterion', key: buyKey(def.id), field: def.id, def }); } });
  groupsOf(defs).forEach((group) => out.push({ kind: 'sum', key: buyKey(sumField(group)), field: sumField(group), group }));
  [RANK_FIELD, FLAG_COUNT_FIELD, FLAGS_FIELD, STOPS_FIELD, TAGS_FIELD].forEach((field) => out.push({ kind: 'fixed', key: buyKey(field), field }));
  return out;
}

/**
 * Columns seen for the first time start hidden (owner: hidden by default): `seen` is the keys the table already offered,
 * saved in `accounts.prefs`. Returns the new hidden list and seen list, the same arrays when nothing is new
 */
export function hideNewKeys(hidden: string[], seen: string[], keys: readonly string[]): { hidden: string[]; seen: string[] } {
  const fresh = keys.filter((k, i) => seen.indexOf(k) < 0 && keys.indexOf(k) === i);
  if (!fresh.length) return { hidden, seen };
  return { hidden: hidden.concat(fresh.filter((k) => hidden.indexOf(k) < 0)), seen: seen.concat(fresh) };
}

// ---- level buttons: Any, Bad, OK or better, Good, Great, N/A switch -------------------------------------------------------
/** the filter text of each level button: `<0` bad (below so-so), `>-1` so-so or better, `>0` good or better, `>1` great */
export const LEVELS = [{ id: 'bad', filter: '<0' }, { id: 'ok', filter: '>-1' }, { id: 'good', filter: '>0' }, { id: 'great', filter: '>1' }] as const;
export type LevelId = (typeof LEVELS)[number]['id'];
/** the N/A switch suffix: `,?` (comma = OR, ? = no data), no space after the comma */
export const KEEP_NA = ',?';

/** the filter text without the N/A suffix (a space after the comma is read too) */
export function withoutKeepNa(filter: string): string {
  return filter.trim().replace(/\s*,\s*\?$/, '').trim();
}
export const hasKeepNa = (filter: string): boolean => /,\s*\?$/.test(filter.trim());
/** the level a filter text stands for, null for Any (empty) and for a typed filter that is none of the buttons */
export function levelOf(filter: string): LevelId | null {
  const base = withoutKeepNa(filter);
  return LEVELS.find((l) => l.filter === base)?.id ?? null;
}
/** the filter text of a level with the N/A switch on or off; Any is empty: with nothing to pass, no N/A to keep */
export function levelFilter(level: LevelId | null, keepNa: boolean): string {
  const base = level === null ? '' : LEVELS.find((l) => l.id === level)!.filter;
  return base && keepNa ? `${base}${KEEP_NA}` : base;
}
/** the N/A switch on a filter text that is already there (a typed one stays as typed, `,?` appended or taken off) */
export function toggleKeepNa(filter: string, on: boolean): string {
  const base = withoutKeepNa(filter);
  return base && on ? `${base}${KEEP_NA}` : base;
}
