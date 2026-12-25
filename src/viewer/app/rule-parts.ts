/// <reference lib="esnext" />
// What every module of named rules is built of (app/screen-predicates.ts, app/quality-rules.ts): the shape of a rule and its
// params, the reading of a param, a rule out of its parts. It imports no rules, so the modules of rules never import each other
import type { Position } from '../../shared/model';
import type { FilterParams, PredicateDefinition, RuleResult } from '../../shared/filter-tree';
import { kindOf } from '../../shared/security-kind';
import { t } from './i18n';

/** the feeds a named rule reads: the hub criteria, the candles, the annual numbers (step 4), the quality facts (app/quality-feed.ts) */
export type Need = 'criteria' | 'candles' | 'annual' | 'quality';
export interface ParamDef {
  key: string; label: string; hint: string; kind: 'number' | 'optional-number' | 'choice' | 'boolean';
  default: string | number | boolean | null; presets?: number[]; choices?: string[]; /** the word of a choice, the choice itself without it */ choiceLabel?: (value: string) => string; unit?: string; min?: number; max?: number; step?: number;
  /** the reason a value is not available yet (greyed in the pills), null when it is */
  offReason?: (value: string | number) => string | null;
  /** an optional number: the value it gets when turned on */
  onValue?: number;
}
export interface NamedRule extends PredicateDefinition<Position> {
  hint: string; group: 'screens' | 'dividends' | 'fundamentals' | 'structure' | 'quality'; params: ParamDef[]; needs: Need[]; text: (p: FilterParams) => string;
}

/** every param with a non-null default; an optional number that is off has no key */
export const defaultParams = (r: NamedRule): FilterParams => {
  const out: FilterParams = {};
  r.params.forEach((d) => { if (d.default !== null) out[d.key] = d.default; });
  return out;
};

export const num = (v: string | number | boolean | undefined, fallback: number): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
};
export const on = (v: string | number | boolean | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

/** the parts of a rule: a false part fails it, else an unknown part (named) makes it missing, else it matches */
export function byParts(parts: Array<[string, boolean | null]>): RuleResult {
  if (parts.some(([, v]) => v === false)) return { state: 'fail' };
  const unknown = parts.filter(([, v]) => v === null).map(([name]) => name);
  return unknown.length ? { state: 'missing', missing: unknown } : { state: 'match' };
}
/** the fundamentals rules read the annual numbers of a stock (plan composable-screener, step 4): a fund has none, a stock
 * whose ticker file was not read has none yet; both are no data, never a fail */
export const notStock = (p: Position): RuleResult | null => (kindOf(p) === 'stock' ? null : { state: 'missing', missing: [t('Fundamentals: not applicable to funds')] });

/** a rule out of its description and its test; the test gets every param, a default where the tree has none */
export function makeRule(r: Omit<NamedRule, 'evaluate' | 'supported'>, run: (p: Position, q: FilterParams) => RuleResult): NamedRule {
  const full = { ...r, supported: true, evaluate: () => ({ state: 'skip' } as RuleResult) } as NamedRule;
  full.evaluate = (p, params) => run(p, { ...defaultParams(full), ...params });
  return full;
}
