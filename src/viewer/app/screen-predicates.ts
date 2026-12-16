/// <reference lib="esnext" />
// The rules a screen is built of (plan composable-screener, step 1): the registry of shared/filter-tree.ts for the Positions
// rows. It has the rule `column`: the filter of a column header as a leaf of the tree, `params {col, expr}`, where
// `expr` is the same filter text as in the header input. The match itself is shared/typed-columns.ts `cellTest`, the code
// the header filters run, so a rule and a header filter never disagree; the rule only tells an empty cell apart (missing)
import type { Position } from '../../shared/model';
import { flattenRules, type FilterGroupNode, type FilterParams, type FilterRegistry, type FilterRuleNode, type PredicateDefinition, type RuleResult, type RuleState } from '../../shared/filter-tree';
import { isDowntrend, isSteady, isUptrend, threeOf } from '../../shared/candle-structure';
import { isK1 } from '../../shared/k1';
import { rowDripAdjUsd } from './drip';
import { cellTest, compile, type ColumnType, type TypedColumn } from '../../shared/typed-columns';
import type { CompiledFilter } from '../../shared/filter-engine';
import { t } from './i18n';

export const COLUMN_RULE = 'column';

/** `label`: the column title of a key. `app/` never imports `ui/`, so the caller passes `columnLabel` of `ui/position-cols.tsx`; tests pass `(k) => k` */
export interface PredicateContext { typed: TypedColumn<Position>[]; types: Record<string, ColumnType>; label: (key: string) => string; now?: number }

/** the leaf of a column filter */
export const columnRule = (id: string, col: string, expr: string): FilterRuleNode => ({ id, kind: 'rule', predicateKey: COLUMN_RULE, params: { col, expr } });

/** the leaf of a named rule, with its default numbers (no params) */
export const namedRule = (id: string, key: string, negated = false): FilterRuleNode => ({ id, kind: 'rule', predicateKey: key, ...(negated ? { negated: true } : {}) });

const text = (v: string | number | boolean | undefined): string => (v === undefined ? '' : String(v));

/** Stocks keeps 30 calendar years of dividends per share, so a streak is at most 29; raise it when Stocks keeps 60 */
export const DIVIDEND_STREAK_YEARS_KEPT = 29;

/** the feeds a named rule reads: the hub criteria, the candles, the annual numbers (step 4) */
export type Need = 'criteria' | 'candles' | 'annual';
export interface ParamDef {
  key: string; label: string; hint: string; kind: 'number' | 'optional-number' | 'choice' | 'boolean';
  default: string | number | boolean | null; presets?: number[]; choices?: string[]; unit?: string; min?: number; max?: number; step?: number;
  /** the reason a value is not available yet (greyed in the pills), null when it is */
  offReason?: (value: string | number) => string | null;
  /** an optional number: the value it gets when turned on */
  onValue?: number;
}
export interface NamedRule extends PredicateDefinition<Position> {
  hint: string; group: 'screens' | 'dividends' | 'fundamentals' | 'structure'; params: ParamDef[]; needs: Need[]; text: (p: FilterParams) => string;
}

/** every param with a non-null default; an optional number that is off has no key */
export const defaultParams = (r: NamedRule): FilterParams => {
  const out: FilterParams = {};
  r.params.forEach((d) => { if (d.default !== null) out[d.key] = d.default; });
  return out;
};

/** a criteria field as a finite number */
const field = (p: Position, name: string): number | undefined => {
  const v = p.buy?.fields[name];
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
};
const fieldText = (p: Position, name: string): string | undefined => {
  const v = p.buy?.fields[name];
  return typeof v === 'string' ? v : undefined;
};
const num = (v: string | number | boolean | undefined, fallback: number): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
};
const on = (v: string | number | boolean | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

const TFS = ['W', 'M', 'Q', 'Y'] as const;
type Tf = (typeof TFS)[number];
const tfOf = (v: string | number | boolean | undefined): Tf => (TFS.indexOf(v as Tf) >= 0 ? (v as Tf) : 'M');

/** the structure rules share two params (timeframe, basis); the spec's swings basis waits for the weekly bar files */
const structureParams = (): ParamDef[] => [
  { key: 'timeframe', label: t('Timeframe'), hint: t('The candles to look at: W week, M month, Q quarter, Y year'), kind: 'choice', default: 'M', choices: TFS.slice() },
  { key: 'basis', label: t('Basis'), hint: t('candles: the 3 candles of the timeframe. swings: swing highs and lows of weekly bars'), kind: 'choice', default: 'candles', choices: ['candles', 'swings'],
    offReason: (v) => (v === 'swings' ? t('Needs the weekly bar files: later') : null) },
];

/** the rules of this step, built on each call so every text follows the language (each text is a literal passed to t, like guideTopics()) */
export function namedRules(): NamedRule[] {
  const withDefaults = (r: NamedRule, params: FilterParams): FilterParams => ({ ...defaultParams(r), ...params });
  const make = (r: Omit<NamedRule, 'evaluate' | 'supported'>, run: (p: Position, q: FilterParams) => RuleResult): NamedRule => {
    const full = { ...r, supported: true, evaluate: () => ({ state: 'skip' } as RuleResult) } as NamedRule;
    full.evaluate = (p, params) => run(p, withDefaults(full, params));
    return full;
  };
  const structure = (key: string, label: string, hint: string, extra: ParamDef[], textOf: (tf: Tf) => string, test: (c: ReturnType<typeof threeOf>, q: FilterParams) => RuleState): NamedRule => make(
    { key, label, hint, group: 'structure', params: structureParams().concat(extra), needs: ['candles'], text: (q) => textOf(tfOf(q.timeframe)) },
    (p, q) => {
      const tf = tfOf(q.timeframe);
      if (q.basis === 'swings') return { state: 'missing', missing: [t('Needs the weekly bar files: later')] };
      const c = threeOf(p.candles, tf);
      const state = test(c, q);
      return state === 'missing' ? { state, missing: [t('Candles {tf}', { tf })] } : { state };
    });
  return [
    make({ key: 'drips', label: t('DRIPs'), hint: t('DRIPs: pays a dividend and DRIP $ is above 0'), group: 'screens', params: [], needs: [], text: () => t('DRIPs') }, (p) => {
      const raw = p.fields.dividend_amount;
      const div = typeof raw === 'number' ? raw : Number(raw ?? 0);
      const drip = rowDripAdjUsd(p);
      return { state: div > 0 && drip !== null && drip > 0 ? 'match' : 'fail' };
    }),
    make({
      key: 'dividends_trap', label: t('Dividends Trap'), group: 'screens', needs: [],
      hint: t('Dividends Trap: Dist. rate above the first number and Total % below the second: a high payout on a losing position'),
      params: [
        { key: 'minDistRatePct', label: t('Dist. rate above, %'), hint: t('A trap needs a distribution rate above this number'), kind: 'number', default: 8 },
        { key: 'maxTotalGlPct', label: t('Total % below'), hint: t('A trap needs a total gain or loss below this number, in percent'), kind: 'number', default: -10 },
      ],
      text: (q) => {
        const rate = num(q.minDistRatePct, 8);
        const total = num(q.maxTotalGlPct, -10);
        return rate === 8 && total === -10 ? t('Dividends Trap') : t('Dividends Trap (rate >{rate}, total <{total})', { rate, total });
      },
    }, (p, q) => {
      if ((p.distRate ?? 0) <= num(q.minDistRatePct, 8)) return { state: 'fail' };
      if (p.totalGlPct === undefined) return { state: 'missing', missing: [t('Total %')] };
      return { state: p.totalGlPct < num(q.maxTotalGlPct, -10) ? 'match' : 'fail' };
    }),
    make({
      key: 'k1_partnership', label: t('K-1 partnership'), group: 'screens', needs: ['criteria'],
      hint: t('K-1 partnership: a partnership (an MLP, most names end in LP) or a commodity pool fund. Its holders get a Schedule K-1, a separate tax form of each partnership, in place of a Form 1099'),
      params: [], text: () => t('K-1 partnership'),
    }, (p) => ({ state: isK1(p.symbol, [fieldText(p, 'name'), p.description], fieldText(p, 'taxForm')) ? 'match' : 'fail' })),
    make({
      key: 'dividend_growth', label: t('Dividend growth'), group: 'dividends', needs: ['criteria'],
      hint: t('Dividend growth: the dividend per share grew this many calendar years in a row. Stocks keeps 30 years of dividends, so 29 at most today'),
      params: [
        { key: 'minConsecutiveYears', label: t('Years in a row'), hint: t('At least this many years of growth in a row: 10, 25, 50 or your number'), kind: 'number', default: 10, presets: [10, 25, 50], unit: 'y', min: 1, step: 1,
          offReason: (v) => (num(v, 0) > DIVIDEND_STREAK_YEARS_KEPT ? t('Needs 60 years of dividends from Stocks: later') : null) },
        { key: 'minGrowth5YPct', label: t('Growth 5Y at least, %'), hint: t('Also ask that the 5-year dividend growth of Stocks is at least this; off = not asked'), kind: 'optional-number', default: null, onValue: 5, unit: '%', step: 1 },
        { key: 'maxPayoutRatioPct', label: t('Payout up to, %'), hint: t('Also ask that dividends take at most this share of net income; off = not asked'), kind: 'optional-number', default: null, onValue: 75, unit: '%', step: 1 },
      ],
      text: (q) => {
        let s = t('Dividend growth >= {n}y', { n: num(q.minConsecutiveYears, 10) });
        if (on(q.minGrowth5YPct)) s += t(', 5Y growth >= {n}%', { n: q.minGrowth5YPct });
        if (on(q.maxPayoutRatioPct)) s += t(', payout <= {n}%', { n: q.maxPayoutRatioPct });
        return s;
      },
    }, (p, q) => {
      const years = num(q.minConsecutiveYears, 10);
      if (years > DIVIDEND_STREAK_YEARS_KEPT) return { state: 'missing', missing: [t('Dividend streak above 29 years: Stocks keeps 30 years of dividends')] };
      const parts: Array<[string, number | undefined, (v: number) => boolean]> = [[t('Dividend streak'), field(p, 'dividendStreak'), (v) => v >= years]];
      if (on(q.minGrowth5YPct)) { const min = q.minGrowth5YPct; parts.push([t('Dividend growth 5Y'), field(p, 'dividendGrowth5y'), (v) => v >= min]); }
      if (on(q.maxPayoutRatioPct)) { const max = q.maxPayoutRatioPct; parts.push([t('Payout ratio'), field(p, 'payoutRatio'), (v) => v <= max]); }
      if (parts.some(([, v, ok]) => v !== undefined && !ok(v))) return { state: 'fail' };
      const unknown = parts.filter(([, v]) => v === undefined).map(([name]) => name);
      return unknown.length ? { state: 'missing', missing: unknown } : { state: 'match' };
    }),
    structure('uptrend_hh_hl', t('Uptrend'), t('Uptrend: of the last 3 candles each has a higher high and a higher low than the one before (by daily closes, the open candle counts)'), [],
      (tf) => t('Uptrend ({tf})', { tf }), (c) => isUptrend(c)),
    structure('downtrend_lh_ll', t('Downtrend'), t('Downtrend: of the last 3 candles each has a lower high and a lower low than the one before (by daily closes, the open candle counts)'), [],
      (tf) => t('Downtrend ({tf})', { tf }), (c) => isDowntrend(c)),
    structure('steady_consolidation', t('Steady consolidation'), t('Steady consolidation: over the last 3 candles the lows do not fall by more than the allowed drop and the whole range stays within the allowed width'), [
      { key: 'maxLowDropPct', label: t('Low may drop, %'), hint: t('Each low may be below the one before by at most this'), kind: 'number', default: 2, min: 0, step: 0.5 },
      { key: 'maxRangePct', label: t('Range up to, %'), hint: t('From the lowest low to the highest high of the 3 candles, at most this wide'), kind: 'number', default: 15, presets: [12, 15], min: 0, step: 1 },
    ], (tf) => t('Steady consolidation ({tf})', { tf }), (c, q) => isSteady(c, num(q.maxLowDropPct, 2), num(q.maxRangePct, 15))),
  ];
}

/** the feeds the named rules of a tree read, no repeats */
export function treeNeeds(tree: FilterGroupNode | null): Need[] {
  if (!tree) return [];
  const rules = namedRules();
  const out: Need[] = [];
  flattenRules(tree).forEach((n) => { rules.find((r) => r.key === n.predicateKey)?.needs.forEach((d) => { if (out.indexOf(d) < 0) out.push(d); }); });
  return out;
}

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
  const reg: FilterRegistry<Position> = { [COLUMN_RULE]: { key: COLUMN_RULE, label: t('Column filter'), supported: true, evaluate } };
  namedRules().forEach((r) => { reg[r.key] = r; });
  return reg;
}

/** the text of a rule in the formula: a column rule is its column title and expression (`Dividend per share >0`), a named rule its
 * `text` with its numbers, an unknown rule its key */
export function ruleLabel(rule: FilterRuleNode, label: (key: string) => string): string {
  if (rule.predicateKey !== COLUMN_RULE) {
    const r = namedRules().find((x) => x.key === rule.predicateKey);
    return r ? r.text({ ...defaultParams(r), ...(rule.params ?? {}) }) : rule.predicateKey;
  }
  const params = rule.params ?? {};
  return `${label(text(params.col))} ${text(params.expr).trim()}`;
}
