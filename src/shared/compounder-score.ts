/// <reference lib="esnext" />
// The computed compounder columns of Positions: the score, the average, the median and the count of known criteria over
// the levels of the criteria the dataset gives (never a criterion id: the definitions come from `meta.defs`). Pure, no DOM.
// A criterion's integer level is put on the scale 0 to 3 (owner 2026-12-12): 0 not ok (below 0), 1 OK (0, so-so), 2 Good
// (+1), 3 Great (+2 and up); N/A (no integer) is not a level. The mode follows the keep N/A switch of the column's own filter
// (shared/criteria-columns.ts): on = only the known levels count, off = every criterion counts and N/A counts as 0
import type { CriteriaDef, CriteriaEntry } from './criteria';
import { scoreOf } from './criteria';
import { CS_PREFIX } from './compounders';

/** the computed columns, their key is `cs:~<kind>`: still a compounder key (feeds, hidden at first), never a dataset field */
export const COMPUTED_KINDS = ['score', 'average', 'median', 'known'] as const;
export type ComputedKind = (typeof COMPUTED_KINDS)[number];
export const COMPUTED_PREFIX = `${CS_PREFIX}~`;
export const computedKey = (kind: ComputedKind): string => `${COMPUTED_PREFIX}${kind}`;
export const isComputedKey = (key: string): boolean => key.startsWith(COMPUTED_PREFIX);
export const computedKind = (key: string): ComputedKind | null => COMPUTED_KINDS.find((k) => computedKey(k) === key) ?? null;

/** an integer level on the scale 0 to 3 */
export const scale03 = (n: number): number => (n >= 2 ? 3 : n === 1 ? 2 : n === 0 ? 1 : 0);

/** the levels of an entry on the scale 0 to 3, one per definition, null = N/A */
export function levelsOf(entry: CriteriaEntry | undefined, defs: readonly Pick<CriteriaDef, 'id'>[]): (number | null)[] {
  return defs.map((d) => { const n = scoreOf(entry, d.id); return n === null ? null : scale03(n); });
}

export interface Stats { score: number; average: number; median: number; known: number }
const medianOf = (xs: number[]): number => {
  const s = xs.slice().sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/**
 * The numbers of one row. `keepNa` on: score, average and median over the known levels only, undefined when none is known;
 * off: over all of them with N/A as 0 (average = score / count). `known` is the same in both modes. No levels at all: undefined
 */
export function statsOf(levels: readonly (number | null)[], keepNa: boolean): Stats | undefined {
  if (!levels.length) return undefined;
  const known = levels.filter((n): n is number => n !== null);
  const used = keepNa ? known : levels.map((n) => n ?? 0);
  if (!used.length) return undefined;
  const score = used.reduce((a, b) => a + b, 0);
  return { score, average: score / used.length, median: medianOf(used), known: known.length };
}

/** the number a computed column shows for a row; undefined for no number */
export function computedValue(kind: ComputedKind, entry: CriteriaEntry | undefined, defs: readonly Pick<CriteriaDef, 'id'>[], keepNa: boolean): number | undefined {
  if (!entry || !defs.length) return undefined;
  const s = statsOf(levelsOf(entry, defs), keepNa);
  if (!s) return kind === 'known' ? 0 : undefined;
  return s[kind];
}
