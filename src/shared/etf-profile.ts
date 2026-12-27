/// <reference lib="esnext" />
// The ETF strategy badges the ETFs hub publishes (api/criteria/etf-profile.json, plan etf-strategy-enums section 6, P3).
// Pure, no DOM. The five lists with their ids, names and tips arrive in the file: no id of a badge is written here, so the
// columns and pick lists follow the file. Rows are read by `fields`, never by position
import type { Locale, Text2 } from './criteria';

export const ETF_PREFIX = 'etf:';
export const ETF_FIELDS = ['strategy', 'benchmark', 'weighting', 'tax', 'role'] as const;
export type EtfField = (typeof ETF_FIELDS)[number];
export type EtfEnumName = 'category' | 'benchmark' | 'weighting' | 'tax' | 'role';
export const etfKey = (field: EtfField): string => `${ETF_PREFIX}${field}`;
export const isEtfKey = (key: string): boolean => key.startsWith(ETF_PREFIX);
export const etfField = (key: string): EtfField | null => ETF_FIELDS.find((f) => etfKey(f) === key) ?? null;
export const enumOf = (field: EtfField): EtfEnumName => (field === 'strategy' ? 'category' : field);

export interface EtfEnumItem { id: string; name: Text2; tip: Text2 | null }
export type EtfEnums = Record<EtfEnumName, EtfEnumItem[]>;
export interface EtfProfileFile { generatedAt: string; enums: EtfEnums; fields: string[]; rows: unknown[][] }
export interface EtfBadge { id: string; verified: boolean }
/** the badges of one symbol by column; `strategy` is the primary category, then the tags, all the owner's own labels */
export type EtfBadges = Record<EtfField, EtfBadge[]>;

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const isText2 = (x: unknown): x is Text2 => isObject(x) && typeof x.en === 'string' && typeof x.ru === 'string';
const itemsOf = (x: unknown): EtfEnumItem[] => (Array.isArray(x) ? x : [])
  .filter((v): v is Record<string, unknown> & { id: string } => isObject(v) && typeof v.id === 'string')
  .map((v) => ({ id: v.id, name: isText2(v.name) ? { en: v.name.en, ru: v.name.ru } : { en: v.id, ru: v.id }, tip: isText2(v.tip) ? { en: v.tip.en, ru: v.tip.ru } : null }));
export const enumsOf = (x: unknown): EtfEnums | null => (isObject(x)
  ? { category: itemsOf(x.category), benchmark: itemsOf(x.benchmark), weighting: itemsOf(x.weighting), tax: itemsOf(x.tax), role: itemsOf(x.role) }
  : null);

/** the file as the viewer reads it, or null when it is not one */
export function parseEtfProfile(json: unknown): EtfProfileFile | null {
  if (!isObject(json) || json.schemaVersion !== 1 || typeof json.generatedAt !== 'string') return null;
  const { fields, rows } = json;
  if (!Array.isArray(fields) || fields.some((f) => typeof f !== 'string') || fields.indexOf('ticker') < 0 || fields.indexOf('category') < 0) return null;
  if (!Array.isArray(rows) || rows.some((r) => !Array.isArray(r) || r.length !== fields.length)) return null;
  const enums = enumsOf(json.enums);
  return enums ? { generatedAt: json.generatedAt, enums, fields: fields as string[], rows: rows as unknown[][] } : null;
}

export function etfSymbols(file: EtfProfileFile): string[] {
  const at = file.fields.indexOf('ticker');
  return file.rows.map((r) => r[at]).filter((s): s is string => typeof s === 'string');
}

export function etfBadgesOf(file: EtfProfileFile, symbol: string): EtfBadges | null {
  const at = file.fields.indexOf('ticker');
  const row = file.rows.find((r) => r[at] === symbol);
  if (!row) return null;
  const get = (name: string): unknown => row[file.fields.indexOf(name)];
  const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []);
  const one = (name: string): EtfBadge[] => { const id = get(name); return typeof id === 'string' ? [{ id, verified: get(`${name}Verified`) === true }] : []; };
  const verified = get('taxVerified');
  return {
    strategy: strings([get('category')]).concat(strings(get('tags'))).map((id) => ({ id, verified: true })),
    benchmark: one('benchmark'),
    weighting: one('weighting'),
    tax: strings(get('tax')).map((id, i) => ({ id, verified: Array.isArray(verified) && verified[i] === true })),
    role: one('role'),
  };
}

/** the mark of a label not checked against the issuer yet */
export const UNVERIFIED_MARK = '?';
/** what a filter reads: the ids joined by one space, an unverified id followed by `?` */
export const badgeText = (list: readonly EtfBadge[]): string => list.map((b) => (b.verified ? b.id : `${b.id}${UNVERIFIED_MARK}`)).join(' ');
const itemOf = (enums: EtfEnums, field: EtfField, id: string): EtfEnumItem | undefined => enums[enumOf(field)].find((x) => x.id === id);
export const badgeName = (enums: EtfEnums, field: EtfField, id: string, locale: Locale): string => itemOf(enums, field, id)?.name[locale] ?? id;
export const badgeTip = (enums: EtfEnums, field: EtfField, id: string, locale: Locale): string => itemOf(enums, field, id)?.tip?.[locale] ?? '';
/** the ids of a column's list, in the order of the file */
export const choicesOf = (enums: EtfEnums, field: EtfField): string[] => enums[enumOf(field)].map((x) => x.id);
