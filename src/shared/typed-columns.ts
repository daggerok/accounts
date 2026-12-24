/// <reference lib="esnext" />
// Typed columns of every table of the viewer (owner 2026-11-24: type autodetection, typed sort and a filter for every
// column, in Positions and in the ⤢ tables alike). Detection, the filter grammar and matching are the workspace block
// in ./filter-engine.ts, copied verbatim and never edited here. This module wraps it with the two things our data needs
// and the block lacks: the payment frequency type and Fidelity's own date form (Dec-12-2026); both could move into the
// block later. It also holds the typed sort and the small state rules of a table header. Pure, no DOM
import { fromLegacyMask } from './account-mask';
import { ALL_COL_TYPES, COL_TYPE_LABELS, COL_TYPE_NAMES, compileFilter, detectColType, isEmptyCell, parseCellValue, wallClockNow, type ColType, type CompiledFilter } from './filter-engine';
import type { NamedRange } from './named-ranges';

export type ColumnType = ColType | 'frequency';
export const ALL_TYPES: ColumnType[] = (ALL_COL_TYPES as ColumnType[]).concat('frequency');
export const TYPE_LABELS: Record<ColumnType, string> = { ...COL_TYPE_LABELS, frequency: 'FRQ' };
export const TYPE_NAMES: Record<ColumnType, string> = { ...COL_TYPE_NAMES, frequency: 'payment frequency' };
// one example of a filter, no comma (owner 2026-12-07: a comma in a sample read as two examples, while it means OR)
export const TYPE_PLACEHOLDERS: Record<ColumnType, string> = { string: 'apple !pie', number: '10..50', percent: '5..20', currency: '>1B', date: '>2026-12', datetime: '>2026-12-01T09:30', time: '09:30..16:00', frequency: 'monthly' };
/**
 * The help of a filter (the title of its input), one example a line with what it does (owner 2026-12-07: "each example
 * we can put as a separate line in tooltip, so it will be clean that comma is not a divider for filter examples"):
 * a comma inside an example is part of that one filter (OR). Each line is translated on its own
 */
export const TYPE_HELP: Record<ColumnType, readonly string[]> = {
  string: [
    'Text filter, one example a line:',
    'apple pie - a space = AND: both words',
    'apple,pear - a comma = OR: either word',
    'apple and pie - and or && = a space (AND)',
    'apple or pear - or or || = a comma (OR)',
    '"or" - the word or itself (quoted)',
    '!apple - without the word (NOT)',
    '"apple pie" - the exact phrase',
    '=apple - exactly this text',
    '^app - starts with',
    'pie$ - ends with',
    '/^a.*e$/ - a regular expression',
    '? - empty',
    '!? - has a value',
  ],
  number: [
    'Number filter, one example a line:',
    '10..50 - from 10 to 50 (10 and 50 included)',
    '..50 - up to 50 (50 included)',
    '10.. - from 10 (10 included)',
    '10+ - 10 and above (same as 10..)',
    '50- - 50 and below (same as ..50)',
    '10+ 50- - a space = AND: same as 10..50',
    '>10..50 - above 10 up to 50 (10 left out)',
    '10..<50 - from 10 below 50 (50 left out)',
    '..<50 - below 50',
    '>10 - above 10 (also >= < <= =22 !=22)',
    '>1.5K - suffixes K M B T',
    '>10 <50 - a space = AND: above 10 and below 50 (10 and 50 excluded)',
    '<10,>50 - a comma = OR: below 10 or above 50',
    '>10 and <50 - and or && = a space (AND)',
    '<10 or >50 - or or || = a comma (OR)',
    '!10..50 - NOT: outside 10 to 50',
    '? - unavailable',
    '!? - available',
  ],
  percent: [
    'Percentage filter, one example a line:',
    '10..15 - from 10% to 15% (10% and 15% included)',
    '>10..15 - above 10% up to 15% (10% left out)',
    '5+ - 5% and above (5% included)',
    '0- - 0% and below (0% included)',
    '..<0 - below 0%',
    '>5 - above 5%',
    '=12.5 - rounds like the shown value',
    '>5 <20 - a space = AND: above 5% and below 20% (5% and 20% excluded)',
    '<0,>10 - a comma = OR: below 0% or above 10%',
    '!10..15 - NOT: outside 10% to 15%',
    '? - unavailable',
    '!? - available',
  ],
  currency: [
    'Money filter, one example a line:',
    '10..20 - from $10 to $20 ($10 and $20 included)',
    '>10..<20 - above $10 and below $20 (both left out)',
    '..500M - up to 500 million (500 million included)',
    '1B+ - 1 billion and above (1 billion included)',
    '500M- - 500 million and below (same as ..500M)',
    '>1B - above 1 billion (suffixes K M B T)',
    '>$1B - the same: the $ is optional',
    '>10 <50 - a space = AND: above $10 and below $50 ($10 and $50 excluded)',
    '<10,>50 - a comma = OR: below $10 or above $50',
    '!10..20 - NOT: outside $10 to $20',
    '? - unavailable',
    '!? - available',
  ],
  date: [
    'Date filter, one example a line:',
    '>2024-06-01 - after the day',
    '2024 - the whole year',
    '2024-06 - the whole month',
    '2024-01..2024-06 - from January to June 2024',
    '2024-01..<2024-06 - from January until June 2024 (June left out)',
    '2024-06+ - from June 2024 on (June included)',
    '2024- - up to the end of 2024',
    'today - also yesterday',
    '-7d.. - the last 7 days (d w m y = days weeks months years; + ahead)',
    '>2024-01 <2024-07 - a space = AND: both hold',
    '2024-01,2024-03 - a comma = OR: January or March',
    '!2024 - NOT: outside 2024',
    '? - empty',
  ],
  datetime: [
    'Date and time filter, one example a line:',
    '>2024-06-01T09:30 - after that minute',
    '2024-06-01 - the whole day',
    '2024-01..2024-06 - from January to June 2024',
    '2024-06-01+ - from that day on (the day included)',
    'today - the whole day of today',
    '-7d.. - the last 7 days',
    '>2024-06-01T09:30 <2024-06-01T16:00 - a space = AND: both hold',
    '2024-06-01,2024-06-03 - a comma = OR: either day',
    '!today - NOT: any day but today',
    '? - empty',
  ],
  time: [
    'Time filter, one example a line:',
    '09:30..16:00 - from 09:30 to 16:00 (both minutes included)',
    '09:30..<16:00 - from 09:30 until 16:00 (16:00 left out)',
    '16:00+ - from 16:00 on (16:00 included)',
    '09:30- - up to 09:30 (09:30 included)',
    '>09:30 - after 09:30',
    '=12:00 - the whole minute',
    '>09:30 <16:00 - a space = AND: both hold',
    '<09:30,>16:00 - a comma = OR: before 09:30 or after 16:00',
    '!12:00 - NOT: any minute but 12:00',
    '? - empty',
  ],
  frequency: [
    'Frequency filter, one example a line:',
    'monthly - by name (or quarterly or semi-annually or annually)',
    '>=4 - payments a year: 4 or more',
    '2..12 - from 2 to 12 payments a year (2 and 12 included)',
    '>2..12 - above 2 up to 12 payments a year (2 left out)',
    '4+ - 4 or more payments a year (same as >=4)',
    '>=2 <=4 - a space = AND: both hold',
    'monthly,quarterly - a comma = OR: either one',
    '!monthly - NOT: any but monthly',
    '? - empty',
  ],
};
const asType = (v: unknown): ColumnType | undefined => (ALL_TYPES.indexOf(v as ColumnType) >= 0 ? (v as ColumnType) : undefined);

/**
 * One column of a table: `text` is the cell as the table shows it (the sample of the type detection and what a text
 * filter reads), `value` the exact number behind a numeric cell, so sort and filters compare full precision
 */
export interface TypedColumn<T> {
  key: string;
  text: (row: T) => string;
  value?: (row: T) => number | null | undefined;
  /** the type when the text cannot tell it (a duration "12:40" reads as a time of day); a picked type still wins */
  type?: ColumnType;
  /** the types a word column may have (Frequency: string and frequency; Type, Sector: string): a number, percent,
   * money or date type, picked with the badge or saved earlier, is ignored for it, so its pick list always stays */
  allowed?: readonly ColumnType[];
  /** a text column's own order (the Sweep chips by strength): the number its cells sort by as text, smaller first in A
   * to Z; an empty cell stays last */
  rank?: (row: T) => number;
  /** the named classes a numeric column offers in its list (Market cap: Mega to Micro); a pick writes the range into its filter */
  namedRanges?: readonly NamedRange[];
}

// ---- payment frequency: an ordinal, compared by payments a year ----------------------------------------------------

const PER_YEAR: [string, number][] = [['weekly', 52], ['monthly', 12], ['quarterly', 4], ['semiannually', 2], ['semiannual', 2], ['annually', 1], ['annual', 1], ['yearly', 1]];
const letters = (s: string): string => s.toLowerCase().replace(/[^a-z]/g, '');

/** Monthly 12, Quarterly 4, Semi-annually 2, Annually 1 payments a year; NaN for anything else */
export function perYear(text: string): number {
  const w = letters(text);
  const hit = PER_YEAR.find((x) => x[0] === w);
  return hit ? hit[1] : NaN;
}

/** a word typed into a frequency filter: a whole name or the start of one (month, quart, semi, ann) */
function wordPerYear(word: string): number {
  const w = letters(word);
  if (!w) return NaN;
  const hit = PER_YEAR.find((x) => x[0] === w) ?? PER_YEAR.find((x) => x[0].indexOf(w) === 0);
  return hit ? hit[1] : NaN;
}

// ---- Fidelity's date form ------------------------------------------------------------------------------------------

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const SITE_DATE = /\b([A-Za-z]{3})-(\d{1,2})-(\d{4})\b/g;

/** "Dec-12-2026" (the site's way, in a cell or typed into a filter) -> "2026-12-12", the form the engine reads */
export function isoDates(text: string): string {
  return text.replace(SITE_DATE, (all: string, mon: string, day: string, year: string) => {
    const m = MONTHS.indexOf(mon.toLowerCase());
    return m < 0 ? all : `${year}-${String(m + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
  });
}

// ---- detection -----------------------------------------------------------------------------------------------------

const SAMPLE = 60; // the engine's own sample size
const AGREE = 0.8; // and its share of the filled cells that must agree

/** the type of a column from its cell texts: payment frequency when 80% of the filled cells are one, else the engine's answer */
export function detectType(samples: string[]): ColumnType {
  const filled = samples.map((s) => String(s ?? '').trim()).filter((s) => !isEmptyCell(s)).slice(0, SAMPLE);
  if (!filled.length) return 'string';
  if (filled.filter((s) => !Number.isNaN(perYear(s))).length >= Math.ceil(filled.length * AGREE)) return 'frequency';
  return detectColType(filled.map(isoDates));
}

interface ColumnTypes { types: Record<string, ColumnType>; detected: Record<string, ColumnType> }

/**
 * The types of the columns of a table. Detected from `sample`, the rows before any filter, so a filter never changes
 * the type of its own column; `overrides` are the types the owner set with the header badge
 */
export function columnTypes<T>(cols: TypedColumn<T>[], sample: T[], overrides: Record<string, ColumnType> = {}): ColumnTypes {
  const out: ColumnTypes = { types: {}, detected: {} };
  cols.forEach((c) => {
    const texts: string[] = [];
    for (let i = 0; i < sample.length && texts.length < SAMPLE; i += 1) {
      const text = c.text(sample[i]!);
      if (!isEmptyCell(text)) texts.push(text);
    }
    const found = c.type ?? detectType(texts);
    out.detected[c.key] = c.allowed && c.allowed.indexOf(found) < 0 ? c.allowed[0]! : found;
    const picked = overrides[c.key];
    out.types[c.key] = picked && (!c.allowed || c.allowed.indexOf(picked) >= 0) ? picked : out.detected[c.key]!;
  });
  return out;
}

// ---- values, sort --------------------------------------------------------------------------------------------------

export const isNumeric = (type: ColumnType): boolean => type === 'number' || type === 'percent' || type === 'currency';

/** the number a cell is compared by for its column type; NaN when it has none (text columns always) */
export function cellNumber<T>(col: TypedColumn<T>, row: T, type: ColumnType): number {
  if (type === 'string') return NaN;
  if (type === 'frequency') return perYear(col.text(row));
  if (isNumeric(type) && col.value) {
    const raw = col.value(row);
    return typeof raw === 'number' && Number.isFinite(raw) ? raw : NaN;
  }
  return parseCellValue(isoDates(col.text(row)), type);
}

/**
 * Rows in the order of one column: text by text (numbers inside it by value), every other type by its number, so
 * payment frequency goes by payments a year (desc = Monthly first) and dates by the calendar. Empty cells come last in
 * both directions; rows that compare equal keep the order they came in
 */
export function sortRows<T>(rows: T[], col: TypedColumn<T>, type: ColumnType, dir: 1 | -1): T[] {
  const keyed = rows.map((row, i) => {
    if (type === 'string') { const text = col.text(row).trim(); return { row, i, text, num: col.rank ? col.rank(row) : 0, empty: isEmptyCell(text) }; }
    const num = cellNumber(col, row, type);
    return { row, i, text: '', num, empty: Number.isNaN(num) };
  });
  keyed.sort((a, b) => {
    if (a.empty || b.empty) return a.empty === b.empty ? a.i - b.i : a.empty ? 1 : -1;
    const d = type === 'string' && !col.rank ? a.text.localeCompare(b.text, undefined, { numeric: true, sensitivity: 'base' }) : a.num - b.num;
    return d ? d * dir : a.i - b.i;
  });
  return keyed.map((k) => k.row);
}

// ---- filters -------------------------------------------------------------------------------------------------------

/** a filter expression for a column type, in the engine's grammar; null when empty, `ok: false` with the reason when it cannot be read */
export function compile(typed: string, type: ColumnType, now: number = wallClockNow()): CompiledFilter | null {
  const input = fromLegacyMask(typed); // an account filter saved with the old mask (three middle dots) still matches
  if (type === 'frequency') {
    // words become payments a year, then it is a number filter: monthly = 12, >=quarterly = >=4, !annually = !1;
    // and, or stay for the engine (AND, OR)
    let bad = '';
    const numbers = input.replace(/[A-Za-z][A-Za-z-]*/g, (word: string) => {
      if (/^(and|or)$/i.test(word)) return word;
      const n = wordPerYear(word);
      if (Number.isNaN(n)) { bad = bad || word; return word; }
      return String(n);
    });
    return bad ? { ok: false, error: `cannot read "${bad}" as ${TYPE_NAMES.frequency}` } : compileFilter(numbers, 'number', now);
  }
  return compileFilter(type === 'date' || type === 'datetime' ? isoDates(input) : input, type, now);
}

/** one cell against a compiled filter: `hit` is what the header filter says, `empty` that the cell has no value. The header
 * filters (rowTest) and the column rules of a screen (app/screen-predicates.ts) both ask this, so they never disagree */
export function cellTest<T>(col: TypedColumn<T>, type: ColumnType, test: (num: number, text: string) => boolean, row: T): { hit: boolean; empty: boolean } {
  if (type === 'string') {
    const text = col.text(row);
    return { hit: test(NaN, text.toLowerCase()), empty: isEmptyCell(text.trim()) };
  }
  const num = cellNumber(col, row, type);
  return { hit: test(num, ''), empty: Number.isNaN(num) };
}

/** the filters that are filled in and can be read, as one test per row; a filter that cannot be read is ignored (its input says why) */
export function rowTest<T>(cols: TypedColumn<T>[], types: Record<string, ColumnType>, filters: Record<string, string>, now: number = wallClockNow()): ((row: T) => boolean) | null {
  const active: ((row: T) => boolean)[] = [];
  cols.forEach((col) => {
    const type = types[col.key] ?? 'string';
    const compiled = compile(filters[col.key] ?? '', type, now);
    if (!compiled || !compiled.ok) return;
    active.push((row) => cellTest(col, type, compiled.test, row).hit);
  });
  return active.length ? (row) => active.every((test) => test(row)) : null;
}

export function filterRows<T>(rows: T[], cols: TypedColumn<T>[], types: Record<string, ColumnType>, filters: Record<string, string>, now: number = wallClockNow()): T[] {
  const test = rowTest(cols, types, filters, now);
  return test ? rows.filter(test) : rows;
}

/** how many filters are filled in */
export const activeFilters = (filters: Record<string, string>): number => Object.keys(filters).filter((k) => (filters[k] ?? '').trim() !== '').length;

// ---- the state rules of a table header -----------------------------------------------------------------------------

export interface Sort { key: string; dir: 1 | -1 }

/** a click on a header: the same column turns around; a new one starts A to Z for text and largest (latest, most frequent) first for the rest */
export const nextSort = (sort: Sort | null, key: string, type: ColumnType): Sort =>
  (sort && sort.key === key ? { key, dir: sort.dir === 1 ? -1 : 1 } : { key, dir: type === 'string' ? 1 : -1 });

/** one filter set or, when empty, removed */
export function withFilter(filters: Record<string, string>, key: string, value: string): Record<string, string> {
  const next = { ...filters };
  if (value.trim() === '') delete next[key]; else next[key] = value;
  return next;
}

/** a click on the type badge: the next type in the cycle, Shift+click (`reset`) back to the detected one; a type equal to the detected one is no override */
export function withType(overrides: Record<string, ColumnType>, key: string, current: ColumnType, detected: ColumnType, reset: boolean, allowed?: readonly ColumnType[]): Record<string, ColumnType> {
  const cycle = allowed && allowed.length ? allowed : ALL_TYPES;
  const type = reset ? detected : cycle[(cycle.indexOf(current) + 1) % cycle.length]!;
  const next = { ...overrides };
  if (type === detected) delete next[key]; else next[key] = type;
  return next;
}

/** saved filters or types: only non-empty strings stay (types: only known ones) */
export function cleanFilters(v: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  const map = v as Record<string, unknown>;
  Object.keys(map).forEach((k) => { const x = map[k]; if (typeof x === 'string' && x.trim() !== '') out[k] = x; });
  return out;
}
export function cleanTypes(v: unknown): Record<string, ColumnType> {
  const out: Record<string, ColumnType> = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  const map = v as Record<string, unknown>;
  Object.keys(map).forEach((k) => { const x = asType(map[k]); if (x) out[k] = x; });
  return out;
}
