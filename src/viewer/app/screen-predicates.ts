/// <reference lib="esnext" />
// The rules a screen is built of (plan composable-screener, step 1): the registry of shared/filter-tree.ts for the Positions
// rows. Today it has one rule, `column`: the filter of a column header as a leaf of the tree, `params {col, expr}`, where
// `expr` is the same filter text as in the header input. The match itself is shared/typed-columns.ts `cellTest`, the code
// the header filters run, so a rule and a header filter never disagree; the rule only tells an empty cell apart (missing)
import type { Position } from '../../shared/model';
import type { FilterRegistry, FilterRuleNode, RuleResult } from '../../shared/filter-tree';
import { cellTest, compile, type ColumnType, type TypedColumn } from '../../shared/typed-columns';
import type { CompiledFilter } from '../../shared/filter-engine';
import { t } from './i18n';

export const COLUMN_RULE = 'column';

/** `label`: the column title of a key. `app/` never imports `ui/`, so the caller passes `columnLabel` of `ui/position-cols.tsx`; tests pass `(k) => k` */
export interface PredicateContext { typed: TypedColumn<Position>[]; types: Record<string, ColumnType>; label: (key: string) => string; now?: number }

/** the leaf of a column filter */
export const columnRule = (id: string, col: string, expr: string): FilterRuleNode => ({ id, kind: 'rule', predicateKey: COLUMN_RULE, params: { col, expr } });

const text = (v: string | number | boolean | undefined): string => (v === undefined ? '' : String(v));

/** the rules of the Positions rows. The `column` rule: no such column, or an empty expression -> skip (says nothing); an
 * expression that cannot be read -> skip too, as the header ignores it; a hit -> match; no hit on an empty cell -> missing
 * with the column's title; else fail. So `?` and an in-expression `!` still match empty cells as in a header filter, and the
 * rule-level `!` of an empty cell stays missing */
export function buildRegistry(ctx: PredicateContext): FilterRegistry<Position> {
  const byKey = new Map<string, TypedColumn<Position>>();
  ctx.typed.forEach((c) => { if (!byKey.has(c.key)) byKey.set(c.key, c); });
  const compiled = new Map<string, CompiledFilter | null>();
  const evaluate = (p: Position, params: Record<string, string | number | boolean>): RuleResult => {
    const key = text(params.col);
    const expr = text(params.expr);
    const col = byKey.get(key);
    if (!col || expr.trim() === '') return { state: 'skip' };
    const type = ctx.types[key] ?? 'string';
    const memo = `${key}\n${expr}`;
    if (!compiled.has(memo)) compiled.set(memo, compile(expr, type, ctx.now));
    const c = compiled.get(memo);
    if (!c || !c.ok) return { state: 'skip' };
    const r = cellTest(col, type, c.test, p);
    if (r.hit) return { state: 'match' };
    return r.empty ? { state: 'missing', missing: [ctx.label(key)] } : { state: 'fail' };
  };
  return { [COLUMN_RULE]: { key: COLUMN_RULE, label: t('Column filter'), supported: true, evaluate } };
}

/** the text of a rule in the formula: a column rule is its column title and expression (`Dividend per share >0`), any other rule its key
 * (the named rules bring their own text later) */
export function ruleLabel(rule: FilterRuleNode, label: (key: string) => string): string {
  if (rule.predicateKey !== COLUMN_RULE) return rule.predicateKey;
  const params = rule.params ?? {};
  return `${label(text(params.col))} ${text(params.expr).trim()}`;
}
