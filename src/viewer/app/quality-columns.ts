/// <reference lib="esnext" />
// The quality columns (keys `q:<criterion>`), the same on Positions and on the page /quality: the text and the value the filters
// and the sort read, and the tone of a cell. Names and hints: app/quality-texts.ts; the cells are drawn by ui/quality-cols.tsx
import type { Position } from '../../shared/model';
import { QUALITY_CRITERIA, criterionOf, judge, judgeKill, qualityScore, type QualityCriterion, type QualityFacts, type QualityId, type QualityOptions } from '../../shared/quality';
import type { TypedColumn } from '../../shared/typed-columns';
import { NO_FCF_PAYOUT, qualityValueText } from './quality-texts';

export const Q_PREFIX = 'q:';
export const isQualityKey = (key: string): boolean => key.startsWith(Q_PREFIX);
export const qKey = (id: string): string => `${Q_PREFIX}${id}`;
export const Q_SCORE = qKey('score');
export const Q_DIVIDENDS = qKey('dividendsScore');
export const Q_FORM = qKey('form');
export const Q_SHARES_1Y = qKey('shareCountChange1Y');

/** the score first, then the criteria in the order of the table, the 1Y share count after the 5Y one */
export const QUALITY_KEYS: readonly string[] = [Q_SCORE].concat(QUALITY_CRITERIA.flatMap((c) => (c.id === 'shareCountChange' ? [qKey(c.id), Q_SHARES_1Y] : [qKey(c.id)])), [Q_DIVIDENDS, Q_FORM]);

/** the criterion a key shows, with its window; null for the scores and the form */
export function criterionOfKey(key: string): { c: QualityCriterion; o: QualityOptions } | null {
  if (key === Q_SHARES_1Y) return { c: criterionOf('shareCountChange'), o: { years: 1 } };
  const c = QUALITY_CRITERIA.find((x) => qKey(x.id) === key);
  return c ? { c, o: {} } : null;
}

const scoreOf = (key: string, f: QualityFacts): number | null => (key === Q_SCORE ? qualityScore(f) : f.dividendsScore);

/** a q: column as the filters and the sort read it; no data is an empty cell */
export function qualityColumn(key: string): TypedColumn<Position> {
  if (key === Q_FORM) return { key, text: (p) => (p.quality ? (p.quality.form === 'k1' ? 'K-1' : '1099') : ''), type: 'string', allowed: ['string'] };
  const of = criterionOfKey(key);
  if (!of) {
    const value = (p: Position): number | undefined => (p.quality ? scoreOf(key, p.quality) ?? undefined : undefined);
    return { key, text: (p) => { const v = value(p); return v === undefined ? '' : String(v); }, value, type: 'number' };
  }
  const { c, o } = of;
  const raw = (p: Position): number | boolean | null => (p.quality ? c.value(p.quality, o) : null);
  if (c.test === 'yes') return { key, text: (p) => qualityValueText(c, raw(p)), type: 'string', allowed: ['string'] };
  return { key, text: (p) => qualityValueText(c, raw(p)), value: (p) => { const v = raw(p); return typeof v !== 'number' ? undefined : Number.isFinite(v) ? v : NO_FCF_PAYOUT; }, type: c.unit === '%' ? 'percent' : 'number' };
}

/** how a cell is coloured: `bad` = its kill switch fired, `strong` = at the strict border or better (a criterion with no strict one: at its norm) */
export function qualityTone(id: QualityId, f: QualityFacts, o: QualityOptions = {}): 'bad' | 'strong' | '' {
  const c = criterionOf(id);
  if (judgeKill(c, f) === 'pass') return 'bad';
  return c.value(f, o) !== null && judge(c, f, c.strict === null ? o : { ...o, border: c.strict }) === 'pass' ? 'strong' : '';
}
