/// <reference lib="esnext" />
// The buy criteria published by the Stocks app (api/stocks/criteria.json) and the ETFs hub (api/criteria/etfs.json), plan
// buy-scorecards-f7ee2b56 section 6.2. Pure, no DOM. accounts needs no code of those apps: the integers, the definitions
// (`defs`: id, icon, group, names and tips in EN and RU, the level table) and the stops arrive in the file. No id of a
// criterion, stop or tag is written in this repo: the columns, the texts and the filters all follow the `defs` and `stops`
// of the file (owner 2026-12-11: ids with a time window get renamed, so nothing here may hardcode one)

export type Locale = 'en' | 'ru';
export interface Text2 { en: string; ru: string }
export interface CriteriaDef { id: string; icon: string; group: string; reads: string[]; range: [number, number]; name: Text2; tip: Text2; levels: string; substitute: boolean }
export interface CriteriaStop { id: string; icon: string; title: Text2 }
/** a row of the file by field name: the values the file holds for one symbol */
export type CriteriaEntry = Record<string, unknown>;
export interface CriteriaFile {
  schemaVersion: number;
  criteriaVersion: number;
  generatedAt: string;
  asOf: { feed: string; price: string | null };
  defs: CriteriaDef[];
  stops: CriteriaStop[];
  fields: string[];
  rows: unknown[][];
}
export type Word = 'great' | 'good' | 'so-so' | 'weak' | 'bad';

/** the field the symbol is in */
const KEY_FIELDS = ['ticker', 'symbol'];
const isText2 = (x: unknown): x is Text2 => !!x && typeof x === 'object' && typeof (x as Text2).en === 'string' && typeof (x as Text2).ru === 'string';
const text2 = (x: unknown, fallback: string): Text2 => (isText2(x) ? { en: x.en, ru: x.ru } : { en: fallback, ru: fallback });

/**
 * The file as the viewer reads it, or null when it is not one: another schema, no `fields`, a row of another width, no
 * symbol field. A definition or stop without an id is dropped; the rest of a file with a newer `criteriaVersion` is read as it is
 */
export function parseCriteria(json: unknown): CriteriaFile | null {
  const d = json as Partial<CriteriaFile> | null;
  if (!d || typeof d !== 'object' || d.schemaVersion !== 1 || typeof d.criteriaVersion !== 'number' || typeof d.generatedAt !== 'string') return null;
  if (!Array.isArray(d.fields) || d.fields.some((f) => typeof f !== 'string') || !d.fields.some((f) => KEY_FIELDS.indexOf(f) >= 0)) return null;
  if (!Array.isArray(d.rows) || d.rows.some((r) => !Array.isArray(r) || r.length !== d.fields!.length)) return null;
  const asOf = d.asOf && typeof d.asOf === 'object' ? d.asOf : { feed: d.generatedAt, price: null };
  const defs: CriteriaDef[] = (Array.isArray(d.defs) ? d.defs : []).filter((x) => !!x && typeof x === 'object' && typeof (x as CriteriaDef).id === 'string' && typeof (x as CriteriaDef).group === 'string')
    .map((x) => {
      const r = x as Partial<CriteriaDef> & { id: string; group: string };
      const range = Array.isArray(r.range) && typeof r.range[0] === 'number' && typeof r.range[1] === 'number' ? [r.range[0], r.range[1]] as [number, number] : [-3, 3] as [number, number];
      return { id: r.id, icon: typeof r.icon === 'string' ? r.icon : '', group: r.group, reads: Array.isArray(r.reads) ? r.reads.filter((s): s is string => typeof s === 'string') : [], range, name: text2(r.name, r.id), tip: text2(r.tip, ''), levels: typeof r.levels === 'string' ? r.levels : '', substitute: r.substitute === true };
    });
  const stops: CriteriaStop[] = (Array.isArray(d.stops) ? d.stops : []).filter((x) => !!x && typeof x === 'object' && typeof (x as CriteriaStop).id === 'string')
    .map((x) => { const r = x as Partial<CriteriaStop> & { id: string }; return { id: r.id, icon: typeof r.icon === 'string' ? r.icon : '', title: text2(r.title, r.id) }; });
  return { schemaVersion: 1, criteriaVersion: d.criteriaVersion, generatedAt: d.generatedAt, asOf: { feed: typeof asOf.feed === 'string' ? asOf.feed : d.generatedAt, price: typeof asOf.price === 'string' ? asOf.price : null }, defs, stops, fields: d.fields.slice(), rows: d.rows as unknown[][] };
}

const indexes = new WeakMap<CriteriaFile, Map<string, number>>();
/** the row of every symbol, built once per file */
function indexOfFile(file: CriteriaFile): Map<string, number> {
  let map = indexes.get(file);
  if (!map) {
    const at = file.fields.findIndex((f) => KEY_FIELDS.indexOf(f) >= 0);
    map = new Map();
    file.rows.forEach((r, i) => { const s = r[at]; if (typeof s === 'string' && !map!.has(s)) map!.set(s, i); });
    indexes.set(file, map);
  }
  return map;
}
/** the symbols of the file */
export const criteriaSymbols = (file: CriteriaFile): string[] => Array.from(indexOfFile(file).keys());

/** the values of one symbol by field name, or null when the file has no row for it */
export function entryOf(file: CriteriaFile, symbol: string): CriteriaEntry | null {
  const i = indexOfFile(file).get(symbol);
  if (i === undefined) return null;
  const row = file.rows[i]!;
  const out: CriteriaEntry = {};
  file.fields.forEach((f, k) => { out[f] = row[k]; });
  return out;
}

// ---- scale: plan 2.1 --------------------------------------------------------------------------------------------
/** great >= 2, good 1, so-so 0, weak -1, bad <= -2; null = N/A */
export function scoreWord(n: number | null | undefined): Word | null {
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  return n >= 2 ? 'great' : n === 1 ? 'good' : n === 0 ? 'so-so' : n === -1 ? 'weak' : 'bad';
}
/** the colour classes of an integer: green for good and great, neutral for 0, red for weak and bad, grey for N/A; the extremes bold */
export function scoreClass(n: number | null | undefined): string {
  const w = scoreWord(n);
  return w === 'great' ? 'gain font-semibold' : w === 'good' ? 'gain' : w === 'so-so' ? '' : w === 'weak' ? 'loss' : w === 'bad' ? 'loss font-semibold' : 'text-muted';
}
const WORDS: Record<Locale, Record<Word, string>> = {
  en: { great: 'great', good: 'good', 'so-so': 'so-so', weak: 'weak', bad: 'bad' },
  ru: { great: 'отлично', good: 'хорошо', 'so-so': 'так себе', weak: 'слабо', bad: 'плохо' },
};
export const wordText = (w: Word, locale: Locale): string => WORDS[locale][w];
const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));
/** an integer as a cell shows it: +2, 0, -1 */
export const scoreText = (n: number | null | undefined): string => (typeof n === 'number' && Number.isFinite(n) ? signed(n) : '');
const round = (n: number): string => String(Math.round(n * 100) / 100);

/** the integer of a criterion in an entry, null = N/A */
export const scoreOf = (entry: CriteriaEntry | null | undefined, id: string): number | null => { const v = entry?.[id]; return typeof v === 'number' && Number.isFinite(v) ? v : null; };

/** "low: 10, 15, 20 (+3..+1), else -3" -> its direction, bounds and the integer of each bound; null for text it cannot read */
interface Levels { dir: 'low' | 'high'; bounds: number[]; first: number; rest: number }
export function parseLevels(text: string): Levels | null {
  const m = /^(low|high):\s*([-\d.,\s]+?)\s*\(([+-]?\d+)\.\.[+-]?\d+\),\s*else\s*([+-]?\d+)\s*$/.exec(text.trim());
  if (!m) return null;
  const bounds = m[2]!.split(',').map((s) => Number(s.trim()));
  if (!bounds.length || bounds.some((b) => !Number.isFinite(b))) return null;
  return { dir: m[1] as 'low' | 'high', bounds, first: Number(m[3]), rest: Number(m[4]) };
}
/**
 * The level text of a definition ("high: 25, 18, 0 (+3..-2), else -3") for the language of the page: the dataset writes it in
 * English only, the numbers stay and its words are translated ("выше - лучше: 25, 18, 0 (+3..-2), иначе -3"); a text of another
 * shape is shown as it is
 */
export function levelsText(text: string, locale: Locale): string {
  if (locale === 'en' || !parseLevels(text)) return text;
  return text.trim().replace(/^high:/, 'выше - лучше:').replace(/^low:/, 'ниже - лучше:').replace(/,\s*else\b/, ', иначе');
}
/** the bound a value crossed, in words: "up to 35" / "above 50", "50 or more" / "below 10" */
function crossed(l: Levels, v: number, locale: Locale): string {
  const i = l.bounds.findIndex((b) => (l.dir === 'low' ? v <= b : v >= b));
  const last = l.bounds[l.bounds.length - 1]!;
  if (l.dir === 'low') return i >= 0 ? (locale === 'en' ? `up to ${l.bounds[i]}` : `до ${l.bounds[i]}`) : (locale === 'en' ? `above ${last}` : `выше ${last}`);
  return i >= 0 ? (locale === 'en' ? `${l.bounds[i]} or more` : `${l.bounds[i]} и больше`) : (locale === 'en' ? `below ${last}` : `ниже ${last}`);
}

/** the value a criterion judged: the first of the fields it reads that the entry holds */
export function readValue(def: CriteriaDef, entry: CriteriaEntry): number | string | boolean | null {
  for (const r of def.reads) { const v = entry[r]; if (typeof v === 'number' && Number.isFinite(v) || typeof v === 'string' || typeof v === 'boolean') return v; }
  return null;
}

/**
 * The why line of a scored cell, built from the definition, the raw value and the integer (the file stores no texts):
 * "P/E 39.2: above 35, bad (-2)". Without a readable value or level table it is the name, the word and the integer
 */
export function whyLine(def: CriteriaDef, entry: CriteriaEntry, locale: Locale): string {
  const n = scoreOf(entry, def.id);
  const name = def.name[locale];
  if (n === null) return naReason(def, entry, locale);
  const w = scoreWord(n)!;
  const v = readValue(def, entry);
  const levels = parseLevels(def.levels);
  const shown = typeof v === 'number' ? round(v) : v === null ? '' : String(v);
  const head = shown ? `${name} ${shown}` : name;
  const where = levels && typeof v === 'number' ? `${crossed(levels, v, locale)}, ` : '';
  return `${head}: ${where}${wordText(w, locale)} (${signed(n)})`;
}

const TYPES: Record<string, Text2> = {
  reit: { en: 'REIT', ru: 'REIT' }, utility: { en: 'utility', ru: 'коммунальная' }, bank: { en: 'bank', ru: 'банк' }, insurer: { en: 'insurer', ru: 'страховщик' },
  bdc: { en: 'BDC', ru: 'BDC' }, midstream: { en: 'midstream', ru: 'мидстрим' },
};
/**
 * Why a cell has no integer: "not applicable: bank" (the business type makes the criterion meaningless), "not applicable, no
 * dividend" (a dividend criterion of a stock that pays none) or "no data". The file has no flag per cell, so the type is read
 * from `businessType`: a criterion of a bank, REIT, utility, insurer, BDC or midstream company with no integer is called not applicable
 */
export function naReason(def: CriteriaDef, entry: CriteriaEntry, locale: Locale): string {
  if (scoreOf(entry, def.id) !== null) return '';
  const dividends = typeof entry.dividendYield === 'number' ? entry.dividendYield : null;
  const type = typeof entry.businessType === 'string' ? TYPES[entry.businessType] : undefined;
  if (type) return locale === 'en' ? `not applicable: ${type.en}` : `неприменимо: ${type.ru}`;
  if (def.group === 'dividends' && dividends !== null && dividends <= 0) return locale === 'en' ? 'not applicable: no dividend' : 'неприменимо: дивиденда нет';
  return locale === 'en' ? 'no data' : 'нет данных';
}

/** what a Position carries of the criteria: the values of its row by field name, with the texts of the stops and red flags made for the locale of the page */
export interface BuyEntry { source: 'stocks' | 'etfs'; fields: CriteriaEntry; flags: string; stops: string; tags: string; asOf: string; defs: CriteriaDef[]; stopDefs: CriteriaStop[];
  /** the dividend yield of SPY from the ETFs file, the bar of the rule Dividend yield vs SPY; absent when the file has none */
  spyYield?: number }

/** the red flags of an entry as text, worst first as the file lists them: "💰 P/E -3; 🔪 ..." */
export function flagsText(entry: CriteriaEntry, defs: readonly CriteriaDef[], locale: Locale): string {
  const ids = Array.isArray(entry.redFlags) ? entry.redFlags.filter((x): x is string => typeof x === 'string') : [];
  return ids.map((id) => { const d = defs.find((x) => x.id === id); return d ? `${d.icon} ${d.name[locale]} ${scoreText(scoreOf(entry, id))}`.trim() : ''; }).filter(Boolean).join('; ');
}
/** the active stops of an entry as text: "🪤 Yield trap; ..." */
export function stopsText(entry: CriteriaEntry, stops: readonly CriteriaStop[], locale: Locale): string {
  const ids = Array.isArray(entry.stops) ? entry.stops.filter((x): x is string => typeof x === 'string') : [];
  return ids.map((id) => { const s = stops.find((x) => x.id === id); return s ? `${s.icon} ${s.title[locale]}`.trim() : id; }).join('; ');
}
