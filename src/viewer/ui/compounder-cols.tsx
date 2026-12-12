/// <reference lib="esnext" />
// The compounder columns of Positions (plan compounder-tools A-C1), built from the data repo compounders-scores as it was
// read: one column per criterion of `meta.defs` found in the part `levels` (the integer, coloured like the buy criteria),
// then one per field of the part `values` (the number, named and explained by `meta.fields`). No id is written in this
// repo (shared/compounders.ts). All hidden until turned on, in two groups of the columns window; no dataset read, no columns
import type { Position } from '../../shared/model';
import { levelsText, type Locale } from '../../shared/criteria';
import { csKey, measureOf, measureText, type CompoundersSource } from '../../shared/compounders';
import type { CompoundersState } from '../app/compounders-feed';
import { t } from '../app/i18n';
import { DASH } from '../app/format';
import { ScoreCell } from './ScoreCell';
import { ScoreValue } from './ScoreBreakdown';
import { FILTER_EXAMPLES } from './criteria-cols';
import { COMPUTED_KINDS, computedKey, computedValue, type ComputedKind } from '../../shared/compounder-score';
import type { Col } from './position-cols';

export const COMPOUNDER_LEVELS_GROUP = (): string => t('Our columns: Compounder criteria');
export const COMPOUNDER_VALUES_GROUP = (): string => t('Our columns: Compounder measures');

export const COMPOUNDER_SCORE_GROUP = (): string => t('Our columns: Compounder score');

const noRow = (): string => t('no row for this symbol in compounders-scores');

/** the columns of a source: the criteria first, then the values; none until the dataset is read or restored from the cache */
export function compounderCols(state: CompoundersState | null, locale: Locale, keep: ReadonlySet<string> = new Set()): Col[] {
  const src: CompoundersSource | null | undefined = state?.source;
  if (!src) return [];
  const base = { merge: 'static' as const, ours: true as const };
  const levels: Col[] = src.defs.map((d) => ({ ...base, key: csKey(d.id), group: COMPOUNDER_LEVELS_GROUP(), label: `${d.icon} ${d.name[locale]}`.trim(), full: d.name[locale],
    hint: [d.tip[locale], levelsText(d.levels, locale), ...FILTER_EXAMPLES()].filter(Boolean).join('\n'), levels: true, examples: FILTER_EXAMPLES(),
    cell: (p: Position) => <ScoreCell def={d} buy={p.compounder} locale={locale} noRow={noRow()} /> }));
  const values: Col[] = src.measures.map((m) => ({ ...base, key: csKey(m.id), group: COMPOUNDER_VALUES_GROUP(), label: m.name[locale], full: m.name[locale],
    hint: [m.formula[locale], t('Prices of {date}', { date: src.asOf })].filter(Boolean).join('\n'),
    cell: (p: Position) => {
      if (!p.compounder) return <span className="text-muted" title={noRow()}>{DASH}</span>;
      const text = measureText(measureOf(p.compounder.fields, m.id));
      return text ? <span data-measure={m.id}>{text}</span> : <span className="text-muted" title={t('no data')}>{t('n/a')}</span>;
    } }));
  return levels.concat(computedCols(src, keep, locale), values);
}

const NAMES: Record<ComputedKind, () => string> = {
  score: () => t('Compounder score'), average: () => t('Compounder average'), median: () => t('Compounder median'), known: () => t('Compounder available'),
};
const HINTS: Record<ComputedKind, (n: number) => string> = {
  score: (n) => t('The sum of the levels of the {n} criteria, each on a scale of 0 to 3: 0 not ok, 1 OK, 2 good, 3 great. With N/A on, only the criteria that have a level are added (3 known: the sum of those 3, a row with none is N/A); off, N/A counts as 0', { n }),
  average: (n) => t('The sum of the levels divided by the number of criteria counted, 0 to 3. With N/A on, only the criteria that have a level count (3 known: the mean of those 3, a row with none is N/A); off, all {n} count and N/A is 0, so the sum is divided by {n}', { n }),
  median: (n) => t('The middle level of the {n} criteria, 0 to 3; with an even count, the mean of the two middle ones (1.5). With N/A on, only the criteria that have a level count (a row with none is N/A); off, all {n} count and N/A is 0', { n }),
  known: (n) => t('How many of the {n} criteria have data for this stock. The rest are N/A: not enough data to set a level', { n }),
};

/** the one tip every computed column ends with (owner 2026-12-12): the scale, the criteria the numbers are made of, and where the click leads */
export const scaleHint = (src: CompoundersSource, locale: Locale): string =>
  t('Each criterion is put on a scale of 0 to 3 (0 not ok, 1 OK, 2 good, 3 great). The {n} criteria: {names}. Click a number to see how it was calculated', { n: src.defs.length, names: src.defs.map((d) => d.name[locale]).join('; ') });

/**
 * The computed columns (shared/compounder-score.ts) of the dataset's criteria: the number is drawn by the rule of the column's
 * own N/A switch (`keep` = the keys whose filter ends with `,?`), so the cell, the sort and the filter see the same number
 */
export function computedCols(src: CompoundersSource, keep: ReadonlySet<string>, locale: Locale = 'en'): Col[] {
  if (!src.defs.length) return [];
  const n = src.defs.length;
  return COMPUTED_KINDS.map((kind): Col => {
    const key = computedKey(kind);
    return { merge: 'static', ours: true, key, group: COMPOUNDER_SCORE_GROUP(), label: NAMES[kind](), full: NAMES[kind](), levels: true, computed: true, examples: FILTER_EXAMPLES(),
      hint: [HINTS[kind](n), scaleHint(src, locale), ...FILTER_EXAMPLES()].join('\n'),
      cell: (p: Position) => {
        if (!p.compounder) return <span className="text-muted" title={noRow()}>{DASH}</span>;
        const text = measureText(computedValue(kind, p.compounder.fields, p.compounder.levelIds.map((id) => ({ id })), keep.has(key)));
        // a number opens its breakdown; N/A has nothing to break down (the window still names the criteria and says why)
        return <ScoreValue text={text || t('n/a')} kind={kind} symbol={p.symbol} entry={p.compounder.fields} src={src} levelIds={p.compounder.levelIds} keepNa={keep.has(key)} locale={locale} />;
      } };
  });
}
