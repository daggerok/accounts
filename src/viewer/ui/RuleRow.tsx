import { TYPE_HELP, compile } from '../../shared/typed-columns';
import { duplicateNode, canWrap, newNodeId, removeNode, setRule, toggleNegate, wrapInGroup, type FilterGroupNode, type FilterRuleNode } from '../../shared/filter-tree';
import { t } from '../app/i18n';
import { COLUMN_RULE, defaultParams, namedRules } from '../app/screen-predicates';
import { ParamControl } from './ParamControl';
import { ColumnSelect, FIELD_CLASS, valueWidth } from './ColumnSelect';
import { DuplicateIcon, WrapIcon } from './icons';
import { NegateButton } from './NegateButton';
import { screenUniverse } from '../app/screen-universe';
import { columnLabel } from './position-cols';
import { useStore } from './useStore';
import { roundClass } from './Pills';
import { RemoveButton } from './RemoveButton';
import { FILTER_KEYS } from './RulePicker';

const str = (v: string | number | boolean | undefined): string => (v === undefined ? '' : String(v));

/** the text of the ! button, one for rules and groups */
export const NEGATE_HINT = (): string => t('Invert (NOT): list what this rule or group does not match. A security with no data stays out');

/** Duplicate and Wrap in group of a rule or a group; a greyed Wrap says why */
export function NodeButtons({ tree, id, onChange }: { tree: FilterGroupNode; id: string; onChange: (t: FilterGroupNode) => void }) {
  const wrap = canWrap(tree, id);
  const dup = t('Duplicate: a copy right after this one');
  const wrapText = wrap ? t('Wrap in group: put this into a new group to join it with other rules by ALL or ANY') : t('At most 3 levels of groups');
  return (
    <>
      <button type="button" data-duplicate aria-label={dup} title={dup} className={roundClass(false)} onClick={() => onChange(duplicateNode(tree, id))}><DuplicateIcon /></button>
      <button type="button" data-wrap aria-label={t('Wrap in group: put this into a new group to join it with other rules by ALL or ANY')} aria-disabled={wrap ? undefined : true} title={wrapText}
        className={`${roundClass(false)}${wrap ? '' : ' cursor-not-allowed opacity-50'}`} onClick={() => { if (wrap) onChange(wrapInGroup(tree, id, newNodeId(tree))); }}><WrapIcon /></button>
    </>
  );
}

// One rule of a group (plan composable-screener, step 2): remove first, then !, the column and its expression, Duplicate, Wrap in group.
// Only draws; the tree changes through the mutators of shared/filter-tree.ts
export function RuleRow({ tree, rule, onChange }: { tree: FilterGroupNode; rule: FilterRuleNode; onChange: (t: FilterGroupNode) => void }) {
  const column = rule.predicateKey === COLUMN_RULE;
  const col = str(rule.params?.col);
  const expr = str(rule.params?.expr);
  const type = useStore(screenUniverse)?.types[col] ?? 'string';
  const c = column && expr.trim() !== '' ? compile(expr, type) : null;
  // as the header input: a filter that cannot apply says why on the first line, then one example a line
  const why = c && !c.ok ? `${t('Cannot apply this filter: {error}', { error: c.error })}.` : '';
  const help = (why ? [why] : []).concat(TYPE_HELP[type].map((l) => t(l))).join('\n');
  return (
    <div className="flex flex-wrap items-center gap-2" data-rule={rule.id}>
      <RemoveButton label={t('Remove this rule (Reset brings it back)')} onClick={() => onChange(removeNode(tree, rule.id))} />
      <NegateButton on={rule.negated === true} label={NEGATE_HINT()} onToggle={() => onChange(toggleNegate(tree, rule.id))} />
      {column ? (
        <>
          <ColumnSelect label={t('Sort column')} keys={FILTER_KEYS()} value={col} onPick={(k) => onChange(setRule(tree, rule.id, COLUMN_RULE, { col: k, expr }))} />
          <input className={`${FIELD_CLASS} min-w-0 ${valueWidth(type)}`} aria-label={t('Filter of {column}', { column: columnLabel(col) })} title={help} aria-invalid={why ? true : undefined} value={expr}
            onChange={(e) => onChange(setRule(tree, rule.id, COLUMN_RULE, { col, expr: e.target.value }))} />
        </>
      ) : (() => {
        const named = namedRules().find((r) => r.key === rule.predicateKey);
        if (!named) return <span className="font-medium text-slate-700 dark:text-slate-200">{rule.predicateKey}</span>;
        const params = { ...defaultParams(named), ...(rule.params ?? {}) };
        return (
          <>
            <span className="font-medium text-slate-700 dark:text-slate-200" title={named.hint} data-named-rule={named.key}>{named.label}</span>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {named.params.map((d) => <ParamControl key={d.key} def={d} params={params} onChange={(next) => onChange(setRule(tree, rule.id, rule.predicateKey, next))} />)}
            </span>
          </>
        );
      })()}
      <NodeButtons tree={tree} id={rule.id} onChange={onChange} />
    </div>
  );
}
