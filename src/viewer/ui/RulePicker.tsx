import type { FilterParams } from '../../shared/filter-tree';
import { t } from '../app/i18n';
import { COLUMN_RULE, defaultParams, namedRules, type NamedRule } from '../app/screen-predicates';
import { roundClass } from './Pills';
import { columnLabel, COLUMNS } from './position-cols';

/** the columns a rule can filter */
export const FILTER_KEYS = (): string[] => COLUMNS().filter((c) => !c.noFilter).map((c) => c.key);

const GROUPS = (): Array<[NamedRule['group'], string]> => [['screens', t('Ready rules')], ['dividends', t('Dividend rules')], ['structure', t('Price structure')], ['fundamentals', t('Fundamentals')]];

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
  return (
    <span className={`relative ${roundClass(false)}`} title={hint} data-rule-picker>
      <svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true"><path d="M6 2v8M2 6h8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
      <select aria-label={label} title={hint} className="absolute inset-0 h-full w-full cursor-pointer rounded-full opacity-0" value="" onChange={(e) => { if (e.target.value) pick(e.target.value); }}>
        <option value="" disabled hidden>{label}</option>
        {GROUPS().map(([g, title]) => {
          const list = rules.filter((r) => r.group === g);
          return list.length === 0 ? null : (
            <optgroup key={g} label={title}>
              {list.map((r) => <option key={r.key} value={`rule:${r.key}`} title={r.supported ? r.hint : r.reason ?? r.label} disabled={!r.supported}>{r.label}</option>)}
            </optgroup>
          );
        })}
        <optgroup label={t('Columns')}>
          {FILTER_KEYS().map((k) => <option key={k} value={`col:${k}`}>{columnLabel(k)}</option>)}
        </optgroup>
      </select>
    </span>
  );
}
