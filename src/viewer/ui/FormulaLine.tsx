/// <reference lib="esnext" />
import { formulaText, type FilterGroupNode } from '../../shared/filter-tree';
import { t } from '../app/i18n';
import { ruleLabel } from '../app/screen-predicates';
import { liveTree } from '../app/screens';
import { columnLabel } from './position-cols';

// The formula of a screen in one line (plan composable-screener, step 1): its rules by column title, joined by AND and OR,
// ! for a part turned around, e.g. `Dividend per share >0 AND !(Dist. rate >8 AND Total % <-10)`; a screen with no rule lists every security
export function FormulaLine({ tree }: { tree: FilterGroupNode }) {
  const text = formulaText(liveTree(tree), (r) => ruleLabel(r, columnLabel));
  return (
    <div className="text-xs text-muted" title={t('Formula of the screen: AND needs every part, OR any part, ! turns a part around')} data-formula>
      {text || t('Every security')}
    </div>
  );
}
