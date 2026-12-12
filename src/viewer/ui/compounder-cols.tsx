/// <reference lib="esnext" />
// The compounder columns of Positions (plan compounder-tools A-C1), built from the data repo compounders-scores as it was
// read: one column per criterion of `meta.defs` found in the part `levels` (the integer, coloured like the buy criteria),
// then one per field of the part `values` (the number, named and explained by `meta.fields`). No id is written in this
// repo (shared/compounders.ts). All hidden until turned on, in two groups of the columns window; no dataset read, no columns
import type { Position } from '../../shared/model';
import type { Locale } from '../../shared/criteria';
import { csKey, measureOf, measureText, type CompoundersSource } from '../../shared/compounders';
import type { CompoundersState } from '../app/compounders-feed';
import { t } from '../app/i18n';
import { DASH } from '../app/format';
import { ScoreCell } from './ScoreCell';
import { FILTER_EXAMPLES } from './criteria-cols';
import type { Col } from './position-cols';

export const COMPOUNDER_LEVELS_GROUP = (): string => t('Our columns: Compounder criteria');
export const COMPOUNDER_VALUES_GROUP = (): string => t('Our columns: Compounder measures');

const noRow = (): string => t('no row for this symbol in compounders-scores');

/** the columns of a source: the criteria first, then the values; none until the dataset is read or restored from the cache */
export function compounderCols(state: CompoundersState | null, locale: Locale): Col[] {
  const src: CompoundersSource | null | undefined = state?.source;
  if (!src) return [];
  const base = { merge: 'static' as const, ours: true as const };
  const levels: Col[] = src.defs.map((d) => ({ ...base, key: csKey(d.id), group: COMPOUNDER_LEVELS_GROUP(), label: `${d.icon} ${d.name[locale]}`.trim(), full: d.name[locale],
    hint: [d.tip[locale], d.levels, ...FILTER_EXAMPLES()].filter(Boolean).join('\n'), levels: true, examples: FILTER_EXAMPLES(),
    cell: (p: Position) => <ScoreCell def={d} buy={p.compounder} locale={locale} noRow={noRow()} /> }));
  const values: Col[] = src.measures.map((m) => ({ ...base, key: csKey(m.id), group: COMPOUNDER_VALUES_GROUP(), label: m.name[locale], full: m.name[locale],
    hint: [m.formula, t('Prices of {date}', { date: src.asOf })].filter(Boolean).join('\n'),
    cell: (p: Position) => {
      if (!p.compounder) return <span className="text-muted" title={noRow()}>{DASH}</span>;
      const text = measureText(measureOf(p.compounder.fields, m.id));
      return text ? <span data-measure={m.id}>{text}</span> : <span className="text-muted" title={t('no data')}>{t('n/a')}</span>;
    } }));
  return levels.concat(values);
}
