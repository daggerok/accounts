import { t } from '../app/i18n';
import { ColumnSelect } from './ColumnSelect';
import { COLUMNS } from './position-cols';

/** the columns a rule can filter */
export const FILTER_KEYS = (): string[] => COLUMNS().filter((c) => !c.noFilter).map((c) => c.key);

// + Rule (plan composable-screener, step 2): the pick of what a new rule is made of; today the filterable columns, a column may be picked more than once
export function RulePicker({ onPick }: { onPick: (key: string) => void }) {
  return <ColumnSelect plus label={t('+ Rule')} hint={t('Add a rule to this group: a ready rule or the filter of a column')} keys={FILTER_KEYS()} onPick={onPick} />;
}
