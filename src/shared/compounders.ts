/// <reference lib="esnext" />
// The compounder measures of the held stocks (plan compounder-tools A-C1): the data repo compounders-scores (pattern
// data-repo), read through the loader of the pinned core scores-core. Pure, no DOM. No field or criterion id is written in
// this repo: the columns follow the fields of the parts read, their names and formulas come from `meta.fields` of the index
// and the criteria from `meta.defs` (the ids carry their time window and get renamed with it, owner 2026-12-11)
import { joinParts, type Loaded } from 'scores-core/loader';
import { parseCriteria, type CriteriaDef, type CriteriaEntry, type Text2 } from './criteria';
import { rangeTickers } from './price-ranges';

/** the data repo and its item: one name */
export const COMPOUNDERS_ITEM = 'compounders-scores';
/** the parts the columns come from: today's values, and the integer levels of the criteria judged from them */
export const VALUES_PART = 'values';
export const LEVELS_PART = 'levels';

/** a value column: the field, its name and the formula it is computed by, each in both languages (an empty formula is none) */
export interface MeasureDef { id: string; name: Text2; formula: Text2 }
/** what was read for the held symbols: the level definitions, the value definitions and the row of each symbol */
export interface CompoundersSource { generatedAt: string; asOf: string; defs: CriteriaDef[]; measures: MeasureDef[]; entries: Record<string, CriteriaEntry> }
/** what a Position carries: the values of its row by field name and the day of the prices they were computed at */
/** `levelIds`: the criteria of the dataset, whose levels the computed columns (shared/compounder-score.ts) count */
export interface CompounderEntry { fields: CriteriaEntry; asOf: string; levelIds: string[] }

/** every compounder column key starts with it; the rest is a field of the dataset */
export const CS_PREFIX = 'cs:';
export const csKey = (field: string): string => `${CS_PREFIX}${field}`;
export const isCsKey = (key: string): boolean => key.startsWith(CS_PREFIX);
export const csField = (key: string): string => key.slice(CS_PREFIX.length);

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const isText2 = (x: unknown): x is Text2 => isObject(x) && typeof x.en === 'string' && typeof x.ru === 'string';

/**
 * A formula as the dataset gives it: a plain string (the data of 2026-12-12 and before, English only) or `{ en, ru }`
 * (after the i18n of compounders-scores). Always read as both languages: a language the dataset lacks takes the English
 */
export function formulaOf(x: unknown): Text2 {
  if (typeof x === 'string') return { en: x, ru: x };
  if (isObject(x) && typeof x.en === 'string') return { en: x.en, ru: typeof x.ru === 'string' && x.ru ? x.ru : x.en };
  return { en: '', ru: '' };
}

/** the definitions of the criteria, read through the same checks as those of the buy criteria files */
export function defsOf(defs: unknown): CriteriaDef[] {
  return parseCriteria({ schemaVersion: 1, criteriaVersion: 0, generatedAt: '', defs, stops: [], fields: ['ticker'], rows: [] })?.defs ?? [];
}

/** the value columns of `fields` (a part's fields without its key), named by `meta.fields`; a field it does not name keeps its id */
export function measuresOf(fields: readonly string[], meta: unknown): MeasureDef[] {
  const named = (Array.isArray(meta) ? meta : []).filter((f): f is Record<string, unknown> => isObject(f) && typeof f.id === 'string');
  return fields.map((id) => {
    const f = named.find((x) => x.id === id && x.in === VALUES_PART) ?? named.find((x) => x.id === id);
    return { id, name: f && isText2(f.name) ? { en: f.name.en, ru: f.name.ru } : { en: id, ru: id }, formula: formulaOf(f?.formula) };
  });
}

/**
 * The source of the held `symbols` out of a loaded dataset: the level columns are the `meta.defs` whose id is a field of the
 * part `levels` (none while the published index has no such part), the value columns the fields of the part `values`; a
 * symbol is found under any spelling a feed may know it by (BRK.B, BRK-B). Null when neither part was read
 */
export function compoundersSourceOf(loaded: Loaded | null, symbols: readonly string[]): CompoundersSource | null {
  if (!loaded) return null;
  const values = loaded.parts[VALUES_PART];
  const levels = loaded.parts[LEVELS_PART];
  if (!values && !levels) return null;
  const meta = isObject(loaded.index.meta) ? loaded.index.meta : {};
  const levelFields = levels ? levels.fields.slice(1) : [];
  const defs = defsOf(meta.defs).filter((d) => levelFields.indexOf(d.id) >= 0);
  const measures = measuresOf(values ? values.fields.slice(1) : [], meta.fields);
  const table = joinParts(loaded, [LEVELS_PART, VALUES_PART]);
  const at = new Map<string, number>();
  table.rows.forEach((r, i) => at.set(String(r[0]), i));
  const entries: Record<string, CriteriaEntry> = {};
  symbols.forEach((s) => {
    const name = rangeTickers(s).find((n) => at.has(n));
    if (name === undefined) return;
    const row = table.rows[at.get(name)!]!;
    const e: CriteriaEntry = {};
    table.fields.forEach((f, k) => { e[f] = row[k]; });
    entries[s] = e;
  });
  const price = loaded.index.asOf?.price;
  return { generatedAt: loaded.index.generatedAt, asOf: typeof price === 'string' ? price : loaded.index.generatedAt, defs, measures, entries };
}

/** a cached source read back through the same checks; null when it is not one */
export function sourceFromJson(x: unknown): CompoundersSource | null {
  if (!isObject(x) || typeof x.generatedAt !== 'string' || typeof x.asOf !== 'string' || !Array.isArray(x.measures) || !isObject(x.entries)) return null;
  const measures = x.measures.filter((m): m is MeasureDef => isObject(m) && typeof m.id === 'string' && isText2(m.name) && (typeof m.formula === 'string' || isObject(m.formula)))
    .map((m) => ({ id: m.id, name: { en: m.name.en, ru: m.name.ru }, formula: formulaOf(m.formula) }));
  const entries: Record<string, CriteriaEntry> = {};
  Object.keys(x.entries).forEach((k) => { const v = (x.entries as Record<string, unknown>)[k]; if (isObject(v)) entries[k] = v; });
  return { generatedAt: x.generatedAt, asOf: x.asOf, defs: defsOf(x.defs), measures, entries };
}

/** a value as its cell shows it: at most two decimals, empty for no number */
export function measureText(v: unknown): string {
  return typeof v === 'number' && Number.isFinite(v) ? String(Math.round(v * 100) / 100) : '';
}
/** the number of a field in an entry, undefined for no number (a filter fails it unless it ends with `,?`) */
export const measureOf = (entry: CriteriaEntry | undefined, field: string): number | undefined => { const v = entry?.[field]; return typeof v === 'number' && Number.isFinite(v) ? v : undefined; };
