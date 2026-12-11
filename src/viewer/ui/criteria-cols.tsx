/// <reference lib="esnext" />
// The buy criteria columns of Positions (plan buy-scorecards A1), one per definition of the published files, built from the
// files' own `defs` and `stops` (no criterion id is written in this repo: shared/criteria-columns.ts). All hidden until turned
// on, in the columns window group "Our columns: Buy criteria"
import type { Position } from '../../shared/model';
import type { Locale } from '../../shared/criteria';
import { FLAGS_FIELD, FLAG_COUNT_FIELD, RANK_FIELD, STOPS_FIELD, TAGS_FIELD, buyColumns, judgedField, type BuyColumn } from '../../shared/criteria-columns';
import { scoreText } from '../../shared/criteria';
import type { CriteriaDef } from '../../shared/criteria';
import type { CriteriaState } from '../app/criteria-feed';
import { t } from '../app/i18n';
import { DASH } from '../app/format';
import { ScoreCell } from './ScoreCell';
import { StopChip } from './StopChip';
import { CellScroll } from './CellScroll';
import type { Col } from './position-cols';

export const BUY_GROUP = (): string => t('Our columns: Buy criteria');

/** the definitions of both files, the Stocks ones first, one per id */
export function criteriaDefs(state: CriteriaState | null): CriteriaDef[] {
  const out: CriteriaDef[] = [];
  [state?.stocks, state?.etfs].forEach((s) => (s?.defs ?? []).forEach((d) => { if (!out.some((x) => x.id === d.id)) out.push(d); }));
  return out;
}

/** the two filter examples of a criterion column, one a line (owner decision 2026-12-11) */
export const FILTER_EXAMPLES = (): string[] => [t('>0 - good or better'), t('>0,? - good or N/A (comma = OR, ? = no data, space = AND)')];

// the names of the groups of the definitions (a group id is not renamed with a window); an unknown group shows its id
const GROUP_NAME = (group: string): string => {
  switch (group) {
    case 'valuation': return t('Valuation');
    case 'entry': return t('Entry point');
    case 'quality': return t('Quality');
    case 'growth': return t('Growth');
    case 'dividends': return t('Dividends');
    case 'safety': return t('Safety and debt');
    case 'moat': return t('Moat');
    default: return group;
  }
};

const FIXED: Record<string, () => [string, string]> = {
  [RANK_FIELD]: () => [t('Buy rank'), t('Buy rank: the sum of the seven group sums, a number to order by, never a score and never used by a filter. Hidden by default')],
  [FLAG_COUNT_FIELD]: () => [t('Red flag count'), t('How many criteria of this row are at -1 or lower (weak or bad)')],
  [FLAGS_FIELD]: () => [t('Red flags'), t('The criteria at -1 or lower, worst first: icon, name and integer')],
  [STOPS_FIELD]: () => [t('Stops'), t('The hard stops active for this row: a ticker with one is never worth buying, whatever its sum')],
  [TAGS_FIELD]: () => [t('Tags'), t('The tags of the row, such as a ready strategy it fits')],
};

const noRow = (): string => t('no row for this symbol in the published criteria files');

function columnOf(c: BuyColumn, locale: Locale): Col {
  const base = { key: c.key, merge: 'static' as const, group: BUY_GROUP(), ours: true as const };
  if (c.kind === 'criterion') {
    const d = c.def;
    return { ...base, label: `${d.icon} ${d.name[locale]}`.trim(), full: d.name[locale], hint: [d.tip[locale], ...FILTER_EXAMPLES()].filter(Boolean).join('\n'), levels: true, examples: FILTER_EXAMPLES(),
      cell: (p: Position) => <ScoreCell def={d} buy={p.buy} locale={locale} noRow={noRow()} /> };
  }
  if (c.kind === 'sum') {
    return { ...base, label: t('{group} sum', { group: GROUP_NAME(c.group) }), hint: t('The sum of the integers of this group and, in brackets, how many criteria were judged; n/a when none was. Hidden by default, no filter or preset uses it'),
      cell: (p: Position) => {
        const sum = p.buy?.fields[c.field];
        const judged = p.buy?.fields[judgedField(c.group)];
        return typeof sum === 'number' && typeof judged === 'number' && judged > 0 ? `${scoreText(sum)} (${judged})` : p.buy ? t('n/a') : DASH;
      } };
  }
  const [label, hint] = FIXED[c.field]!();
  if (c.field === STOPS_FIELD) {
    return { ...base, label, hint, cell: (p: Position) => {
      const ids = Array.isArray(p.buy?.fields[STOPS_FIELD]) ? (p.buy!.fields[STOPS_FIELD] as unknown[]) : [];
      const stops = ids.map((id) => p.buy!.stopDefs.find((s) => s.id === id)).filter((s): s is NonNullable<typeof s> => !!s);
      return p.buy ? <CellScroll className="flex gap-1">{stops.map((s) => <StopChip key={s.id} stop={s} locale={locale} />)}</CellScroll> : DASH;
    } };
  }
  const text = (p: Position): string => (c.field === FLAGS_FIELD ? p.buy?.flags : c.field === TAGS_FIELD ? p.buy?.tags : (() => { const v = p.buy?.fields[c.field]; return typeof v === 'number' ? String(v) : ''; })()) ?? '';
  return { ...base, label, hint, cell: (p: Position) => (c.field === FLAGS_FIELD || c.field === TAGS_FIELD ? <CellScroll>{text(p) || (p.buy ? '' : DASH)}</CellScroll> : text(p) || DASH) };
}

/** the columns of the defs the loaded files carry; none until a file is read or restored from the cache */
export function criteriaCols(state: CriteriaState | null, locale: Locale): Col[] {
  const defs = criteriaDefs(state);
  return defs.length ? buyColumns(defs).map((c) => columnOf(c, locale)) : [];
}
