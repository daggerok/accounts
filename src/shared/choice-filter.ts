/// <reference lib="esnext" />
import { isEmptyCell } from './filter-engine';
// A column's filter picked from a list (owner 2026-11-28: a filter icon by the Account and Type headers, "we can still
// do complex filters by typing"). The picks live IN the filter text, as parts the filter engine already understands:
// ="value" is an exact match and a comma is OR, so `="Stocks …1234", ="ETFs …5678"` shows those two accounts.
// Whatever else was typed stays where it is, and the text can be edited by hand afterwards

/**
 * How a pick matches a cell: `exact` (="value", the whole cell) or `contains` (the bare value, a cell holding it among
 * others: the Sweep chips "PWH PWL", owner 2026-12-07; no chip is a piece of another, so a bare chip finds only itself)
 */
export type ChoiceMatch = 'exact' | 'contains';
/**
 * The list's entry for the cells that hold nothing (owner 2026-12-11: ETFs and funds have no Sector, "--"): last in a
 * list, it picks the engine's own empty filter `?`, which a comma combines with the other picks (OR). The sentinel is
 * never a cell text; ui/ChoiceFilter draws it as the cell shows an empty one
 */
export const EMPTY_CHOICE = '\u0000empty';
/** the part of a filter text that picks this value */
export const choicePart = (value: string, match: ChoiceMatch = 'exact'): string => (value === EMPTY_CHOICE ? '?' : match === 'contains' ? value.replace(/[",]/g, '') : `="${value.replace(/"/g, '')}"`);

/** a filter text cut at its commas (those outside quotes), trimmed, empty parts dropped */
export function filterParts(text: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === '"') quoted = !quoted;
    if (ch === ',' && !quoted) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  out.push(cur.trim());
  return out.filter(Boolean);
}

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** the values of `choices` the filter text picks */
export function pickedChoices(text: string, choices: readonly string[], match: ChoiceMatch = 'exact'): string[] {
  const parts = filterParts(text);
  return choices.filter((c) => parts.some((p) => same(p, choicePart(c, match))));
}

/** the filter text with this value picked or, when it was, not picked any more; other parts keep their place */
export function toggleChoice(text: string, value: string, match: ChoiceMatch = 'exact'): string {
  const parts = filterParts(text);
  const part = choicePart(value, match);
  return (parts.some((p) => same(p, part)) ? parts.filter((p) => !same(p, part)) : parts.concat(part)).join(', ');
}

/** the filter text with every value picked (the list's All, owner 2026-12-06: "either all to select all or none to
 * unselect all"): what was typed by hand stays */
export function pickAll(text: string, choices: readonly string[], match: ChoiceMatch = 'exact'): string {
  return clearChoices(text, choices, match).split(', ').filter(Boolean).concat(choices.map((c) => choicePart(c, match))).join(', ');
}
/** what the two buttons under a list can do: All while a value is not picked yet, None while one is picked */
export function listButtons(text: string, choices: readonly string[], match: ChoiceMatch = 'exact'): { all: boolean; none: boolean } {
  const n = pickedChoices(text, choices, match).length;
  return { all: n < choices.length, none: n > 0 };
}
/** the filter text with no pick left (the list's None): what was typed by hand stays */
export function clearChoices(text: string, choices: readonly string[], match: ChoiceMatch = 'exact'): string {
  const picks = choices.map((c) => choicePart(c, match));
  return filterParts(text).filter((p) => !picks.some((c) => same(c, p))).join(', ');
}

/** what a list does with the filter text: which choices it ticks and what each click writes (ChoiceFilter draws it) */
export interface ListRules { picked: (text: string) => string[]; toggle: (text: string, choice: string) => string; all: (text: string) => string; none: (text: string) => string }
export const choiceRules = (choices: readonly string[], match: ChoiceMatch = 'exact'): ListRules => ({ picked: (t) => pickedChoices(t, choices, match), toggle: (t, c) => toggleChoice(t, c, match), all: (t) => pickAll(t, choices, match), none: (t) => clearChoices(t, choices, match) });

/** the values a column offers: every text it shows, once each, in order */
export function choicesOf<T>(rows: readonly T[], text: (row: T) => string): string[] {
  const seen = new Set<string>();
  rows.forEach((r) => { const v = text(r).trim(); if (v) seen.add(v); });
  return Array.from(seen).sort((a, b) => a.localeCompare(b));
}

/** the most values a column may hold to be picked from a list without asking (more is typed into the filter) */
export const ENUM_MAX = 24;
/**
 * The values of a column that reads like an enum (owner 2026-12-06: "for stuff which like enums we want to have quick
 * filters for selection not typing ... for repeatable words ... like Freq, Qualified, Sector, Type"): its texts repeat
 * (fewer different values than filled cells), 2 to ENUM_MAX of them; else none. Only text columns ask it (ui/TypedHead)
 */
export function enumChoices(texts: readonly string[], max = ENUM_MAX): string[] {
  const trimmed = texts.map((x) => x.trim());
  const filled = trimmed.filter((x) => !isEmptyCell(x));
  const gaps = trimmed.length > filled.length;
  const seen = new Set(filled);
  // an empty cell is a value of its own, last: one word and some empty cells (a flag) is a list of two
  if (seen.size < (gaps ? 1 : 2) || seen.size > max || seen.size >= filled.length) return [];
  const values = Array.from(seen).sort((a, b) => a.localeCompare(b));
  return gaps ? values.concat(EMPTY_CHOICE) : values;
}
/** the list of every enum-like column of a table, by its key, from all its rows (before the filters, so a pick stays) */
export function enumColumns<T>(cols: ReadonlyArray<{ key: string; text: (row: T) => string }>, rows: readonly T[], max = ENUM_MAX): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  cols.forEach((c) => { const values = enumChoices(rows.map((r) => c.text(r)), max); if (values.length) out[c.key] = values; });
  return out;
}
