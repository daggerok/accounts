import type { FilterParams } from '../../shared/filter-tree';
import { t } from '../app/i18n';
import { COLUMN_RULE, defaultParams, namedRules, type NamedRule } from '../app/screen-predicates';
import { SearchMenu, type MenuGroup } from './SearchMenu';
import { columnLabel, COLUMNS } from './position-cols';

/** the columns a rule can filter */
export const FILTER_KEYS = (): string[] => COLUMNS().filter((c) => !c.noFilter).map((c) => c.key);

const GROUPS = (): Array<[NamedRule['group'], string]> => [['screens', t('Ready rules')], ['quality', t('Quality rules')], ['dividends', t('Dividend rules')], ['structure', t('Price structure')], ['fundamentals', t('Fundamentals')]];

/** what a pick makes: the predicate key and its starting params (a column rule starts with an empty filter, a named rule with its defaults) */
export type PickedRule = { predicateKey: string; params: FilterParams };

// + Rule (plan composable-screener, steps 2 and 3): a menu in two parts, the named rules by group, then the columns; a column may be picked more than once.
// A rule that is not supported is listed dimmed with its reason as the title and cannot be picked. Each ready rule carries its hint as the title
export function RulePicker({ onPick }: { onPick: (rule: PickedRule) => void }) {
  const rules = namedRules();
  const label = t('+ Rule');
  const pick = (v: string): void => {
    if (v.startsWith('col:')) onPick({ predicateKey: COLUMN_RULE, params: { col: v.slice(4), expr: '' } });
    else { const r = rules.find((x) => x.key === v.slice(5)); if (r && r.supported) onPick({ predicateKey: r.key, params: defaultParams(r) }); }
  };
  const hint = t('Add a rule to this group: a ready rule or the filter of a column');
  const groups: MenuGroup[] = [
    ...GROUPS().map(([g, title]) => ({ label: title, items: rules.filter((r) => r.group === g).map((r) => ({ value: `rule:${r.key}`, label: r.label, title: r.supported ? r.hint : r.reason ?? r.label, disabled: !r.supported })) })).filter((g) => g.items.length > 0),
    { label: t('Columns'), items: FILTER_KEYS().map((k) => ({ value: `col:${k}`, label: columnLabel(k) })) },
  ];
  return <span data-rule-picker className="inline-flex"><SearchMenu label={label} hint={hint} groups={groups} onPick={pick} /></span>;
}
