/// <reference lib="esnext" />
import { EMPTY_CHOICE, filterParts, type ListRules } from './choice-filter';
// The named classes of a numeric column (owner 2026-12-11: Market cap offers Mega to Micro in its list, before the column's
// name): a pick writes the range into the column's filter text, `10B..<200B`, neighbours join into one range, classes
// that are not neighbours are joined by a comma (OR). The text stays editable by hand; a text the list did not write
// shows no ticks

/** one named class of a numeric column: min <= value < max; a missing end is open. Declared largest first, neighbours share an end */
export interface NamedRange { name: string; min?: number; max?: number }
export interface RangeList { ranges: readonly NamedRange[]; choices: readonly string[] }
export const MARKET_CAP_RANGES: readonly NamedRange[] = [
  { name: 'Mega', min: 200e9 }, { name: 'Large', min: 10e9, max: 200e9 }, { name: 'Mid', min: 2e9, max: 10e9 },
  { name: 'Small', min: 300e6, max: 2e9 }, { name: 'Micro', max: 300e6 },
];

const UNITS: ReadonlyArray<[number, string]> = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];

/** a bound as the filter engine reads it: 200e9 is `200B`, 1.5e9 is `1.5B`, 2500 is `2.5K` */
export function rangeNumber(n: number): string {
  for (const [unit, letter] of UNITS) {
    if (Math.abs(n) >= unit && Number((n / unit).toFixed(3)) * unit === n) return `${Number((n / unit).toFixed(3))}${letter}`;
  }
  return String(n);
}

/** the filter part of the neighbouring classes `from` to `to` (positions in the declared order, from <= to) */
export function runText(ranges: readonly NamedRange[], from: number, to: number): string {
  const min = ranges[to]!.min;
  const max = ranges[from]!.max;
  if (min === undefined && max === undefined) return '!?';
  if (max === undefined) return `${rangeNumber(min!)}+`;
  if (min === undefined) return `..<${rangeNumber(max)}`;
  return `${rangeNumber(min)}..<${rangeNumber(max)}`;
}

/** the filter text of the picked classes: each longest row of neighbours is one range, joined by commas, `?` last */
export function rangeText(ranges: readonly NamedRange[], picked: readonly string[]): string {
  const on = ranges.map((r) => picked.indexOf(r.name) >= 0);
  const parts: string[] = [];
  for (let i = 0; i < ranges.length; i++) {
    if (!on[i]) continue;
    let j = i;
    while (j + 1 < ranges.length && on[j + 1]) j++;
    parts.push(runText(ranges, i, j));
    i = j;
  }
  if (picked.indexOf(EMPTY_CHOICE) >= 0) parts.push('?');
  return parts.join(', ');
}

const norm = (s: string): string => filterParts(s).map((p) => p.toLowerCase().replace(/\s+/g, '')).join(',');

/** the classes a filter text picks: only a text the list itself writes counts, anything else is no ticks */
export function rangePicks(text: string, ranges: readonly NamedRange[]): string[] {
  const known = new Map<string, string[]>();
  for (let i = 0; i < ranges.length; i++) {
    for (let j = i; j < ranges.length; j++) known.set(norm(runText(ranges, i, j)), ranges.slice(i, j + 1).map((r) => r.name));
  }
  const picks = new Set<string>();
  for (const part of filterParts(text)) {
    const key = norm(part);
    if (key === '?') { picks.add(EMPTY_CHOICE); continue; }
    const names = known.get(key);
    if (!names) return [];
    names.forEach((n) => picks.add(n));
  }
  const out = ranges.map((r) => r.name).filter((n) => picks.has(n));
  if (picks.has(EMPTY_CHOICE)) out.push(EMPTY_CHOICE);
  return norm(rangeText(ranges, out)) === norm(text) ? out : [];
}

/** the filter text with this class picked or, when it was, not picked any more; a text typed by hand is replaced by the one pick */
export function toggleRange(text: string, ranges: readonly NamedRange[], name: string): string {
  const picks = rangePicks(text, ranges);
  return rangeText(ranges, picks.indexOf(name) >= 0 ? picks.filter((p) => p !== name) : picks.concat(name));
}

/** the range a class stands for, shown as its tooltip; none for the empty cells */
export function rangeHint(ranges: readonly NamedRange[], name: string): string | undefined {
  const i = ranges.findIndex((r) => r.name === name);
  return i < 0 ? undefined : runText(ranges, i, i);
}

/** the list of every column that has named ranges, by its key; `?` is offered when some row has no number */
export function rangeColumns<T>(cols: ReadonlyArray<{ key: string; value?: (row: T) => number | null | undefined; namedRanges?: readonly NamedRange[] }>, rows: readonly T[]): Record<string, RangeList> {
  const out: Record<string, RangeList> = {};
  cols.forEach((c) => {
    if (!c.namedRanges) return;
    const gap = rows.some((r) => { const v = c.value?.(r); return typeof v !== 'number' || !Number.isFinite(v); });
    out[c.key] = { ranges: c.namedRanges, choices: c.namedRanges.map((r) => r.name).concat(gap ? [EMPTY_CHOICE] : []) };
  });
  return out;
}

export const rangeRules = (list: RangeList): ListRules => ({
  picked: (t) => rangePicks(t, list.ranges),
  toggle: (t, c) => toggleRange(t, list.ranges, c),
  all: () => rangeText(list.ranges, list.choices),
  none: () => '',
});
