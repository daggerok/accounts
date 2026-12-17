import { addGroup, addRule, canAddGroup, newNodeId, removeNode, setCombinator, toggleNegate, type FilterGroupNode } from '../../shared/filter-tree';
import { t } from '../app/i18n';
import { NegateButton } from './NegateButton';
import { Pills, roundClass } from './Pills';
import { RemoveButton } from './RemoveButton';
import { NEGATE_HINT, NodeButtons, RuleRow } from './RuleRow';
import { RulePicker } from './RulePicker';

const COMBINATORS = ['AND', 'OR'] as const;
type Combinator = (typeof COMBINATORS)[number];

// One group of the builder (plan composable-screener, step 2): head with, on a sub-group, remove first, then !, ALL (AND) | ANY (OR), + Rule, + Sub-group and, on a
// sub-group, Duplicate and Wrap in group; the children under it indented, a rule or a group one level deeper.
// Only draws and calls the mutators of shared/filter-tree.ts
export function GroupCard({ tree, node, depth, onChange }: { tree: FilterGroupNode; node: FilterGroupNode; depth: number; onChange: (t: FilterGroupNode) => void }) {
  const root = node.id === tree.id;
  const ring = node.negated ? 'ring-amber-400' : node.combinator === 'AND' ? 'ring-brand-ring' : 'ring-slate-300 dark:ring-slate-600';
  const can = canAddGroup(tree, node.id);
  const subText = can ? t('Add a group inside this one, with its own ALL or ANY') : t('At most 3 levels of groups');
  const both = t('ALL (AND): every rule of the group must pass. ANY (OR): at least one');
  return (
    <div className={`flex flex-col gap-2 rounded-xl p-2 ring-1 ring-inset ${ring}`} data-group={node.id} data-depth={depth}>
      <div className="flex flex-wrap items-center gap-2">
        {/* remove first, on the left (owner 2026-12-16) */}
        {!root && <RemoveButton label={t('Remove this group with its rules (Reset brings it back)')} onClick={() => onChange(removeNode(tree, node.id))} />}
        <NegateButton on={node.negated === true} label={NEGATE_HINT()} onToggle={() => onChange(toggleNegate(tree, node.id))} />
        <span title={both}>
          <Pills<Combinator> items={COMBINATORS} value={node.combinator} label={both} labelOf={(c) => (c === 'AND' ? t('ALL (AND)') : t('ANY (OR)'))}
            onChange={(c) => onChange(setCombinator(tree, node.id, c))} />
        </span>
        <RulePicker onPick={(r) => onChange(addRule(tree, node.id, { id: newNodeId(tree), kind: 'rule', predicateKey: r.predicateKey, params: r.params }))} />
        <button type="button" data-add-group aria-label={t('+ Sub-group')} aria-disabled={can ? undefined : true} title={subText}
          className={`${roundClass(false)} !w-auto px-3 text-xs font-medium${can ? '' : ' cursor-not-allowed opacity-50'}`}
          onClick={() => { if (can) onChange(addGroup(tree, node.id, { id: newNodeId(tree), kind: 'group', combinator: 'AND', children: [] })); }}>{t('+ Sub-group')}</button>
        {!root && <NodeButtons tree={tree} id={node.id} onChange={onChange} />}
      </div>
      {node.children.length > 0 && (
        <div className="ml-3 flex flex-col gap-2">
          {node.children.map((c) => (c.kind === 'group'
            ? <GroupCard key={c.id} tree={tree} node={c} depth={depth + 1} onChange={onChange} />
            : <RuleRow key={c.id} tree={tree} rule={c} onChange={onChange} />))}
        </div>
      )}
    </div>
  );
}
