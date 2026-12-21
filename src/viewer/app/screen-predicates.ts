/// <reference lib="esnext" />
// The rules a screen is built of (plan composable-screener, step 1): the registry of shared/filter-tree.ts for the Positions
// rows. It has the rule `column`: the filter of a column header as a leaf of the tree, `params {col, expr}`, where
// `expr` is the same filter text as in the header input. The match itself is shared/typed-columns.ts `cellTest`, the code
// the header filters run, so a rule and a header filter never disagree; the rule only tells an empty cell apart (missing)
import type { Position } from '../../shared/model';
import { flattenRules, type FilterGroupNode, type FilterParams, type FilterRegistry, type FilterRuleNode, type PredicateDefinition, type RuleResult, type RuleState } from '../../shared/filter-tree';
import { isDowntrend, isSteady, isUptrend, threeOf } from '../../shared/candle-structure';
import { isK1 } from '../../shared/k1';
import { cagrPct, covPct, maxDrawdownPct as drawdownPct, netDebtToCapitalPct, roeAvgPct, roicPct, sharesChangePct, yoyPct, type AnnualRows } from '../../shared/annual-rows';
import { kindOf } from '../../shared/security-kind';
import { rowDripAdjUsd } from './drip';
import { cellTest, compile, type ColumnType, type TypedColumn } from '../../shared/typed-columns';
import type { CompiledFilter } from '../../shared/filter-engine';
import { t } from './i18n';

export const COLUMN_RULE = 'column';

/** `label`: the column title of a key. `app/` never imports `ui/`, so the caller passes `columnLabel` of `ui/position-cols.tsx`; tests pass `(k) => k` */
export interface PredicateContext { typed: TypedColumn<Position>[]; types: Record<string, ColumnType>; label: (key: string) => string; now?: number }

/** the leaf of a column filter */
export const columnRule = (id: string, col: string, expr: string): FilterRuleNode => ({ id, kind: 'rule', predicateKey: COLUMN_RULE, params: { col, expr } });

/** the leaf of a named rule, with its default numbers (no params) or the numbers given */
export const namedRule = (id: string, key: string, negated = false, params?: FilterParams): FilterRuleNode =>
  ({ id, kind: 'rule', predicateKey: key, ...(params ? { params } : {}), ...(negated ? { negated: true } : {}) });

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

/** the fundamentals read from a criteria field; one place each, shared by the rules that ask for the same number */
const netDebtToEbitdaOf = (p: Position): number | undefined => field(p, 'netDebtToEbitda');
const interestCoverageOf = (p: Position): number | undefined => field(p, 'interestCoverage');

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

/** the parts of a rule: a false part fails it, else an unknown part (named) makes it missing, else it matches */
function byParts(parts: Array<[string, boolean | null]>): RuleResult {
  if (parts.some(([, v]) => v === false)) return { state: 'fail' };
  const unknown = parts.filter(([, v]) => v === null).map(([name]) => name);
  return unknown.length ? { state: 'missing', missing: unknown } : { state: 'match' };
}
const atLeast = (v: number | null, min: number): boolean | null => (v === null ? null : v >= min);
const val = (xs: Array<number | null> | undefined, i: number): number | null => {
  const v = xs ? xs[i] : undefined;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};
/** the first `n` values (index 0 the latest year), null when any is missing */
const firstN = (xs: Array<number | null>, n: number): number[] | null => {
  const out: number[] = [];
  for (let i = 0; i < n; i += 1) { const v = val(xs, i); if (v === null) return null; out.push(v); }
  return out;
};
/** the fundamentals rules read the annual numbers of a stock (plan composable-screener, step 4): a fund has none, a stock
 * whose ticker file was not read has none yet; both are no data, never a fail */
const notStock = (p: Position): RuleResult | null => (kindOf(p) === 'stock' ? null : { state: 'missing', missing: [t('Fundamentals: not applicable to funds')] });
const onAnnual = (p: Position, run: (a: AnnualRows) => RuleResult): RuleResult => notStock(p) ?? (p.annual ? run(p.annual) : { state: 'missing', missing: [t('Annual numbers')] });
const yearsOf = (v: string | number | boolean | undefined): number => Math.max(1, Math.round(num(v, 5)));
/** the two growth params of Revenue growth and FCF growth */
const growthParams = (): ParamDef[] => [
  { key: 'minYoYGrowthPct', label: t('Growth 1Y at least, %'), hint: t('The last fiscal year against the one before'), kind: 'number', default: 5, unit: '%', step: 1 },
  { key: 'minCagr3YPct', label: t('Growth 3Y a year at least, %'), hint: t('Compound yearly growth over the last 3 fiscal years'), kind: 'number', default: 5, unit: '%', step: 1 },
];
const yearsParam = (): ParamDef => ({ key: 'lookbackYears', label: t('Years'), hint: t('How many fiscal years back to look'), kind: 'number', default: 5, presets: [5, 10], unit: 'y', min: 1, step: 1 });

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
    // the fundamentals rules (step 4): the annual numbers of compounders-scores, index 0 the latest fiscal year
    make({
      key: 'revenue_growth', label: t('Revenue growth'), group: 'fundamentals', needs: ['annual'], params: growthParams(),
      hint: t('Revenue growth: revenue of the last fiscal year against the year before, and its yearly growth over 3 years'),
      text: (q) => t('Revenue growth 1Y >= {a}%, 3Y >= {b}%', { a: num(q.minYoYGrowthPct, 5), b: num(q.minCagr3YPct, 5) }),
    }, (p, q) => onAnnual(p, (a) => byParts([
      [t('Revenue {n}Y', { n: 1 }), atLeast(yoyPct(val(a.revenue, 0), val(a.revenue, 1)), num(q.minYoYGrowthPct, 5))],
      [t('Revenue {n}Y', { n: 3 }), atLeast(cagrPct(val(a.revenue, 0), val(a.revenue, 3), 3), num(q.minCagr3YPct, 5))],
    ]))),
    make({
      key: 'stable_revenue', label: t('Stable revenue'), group: 'fundamentals', needs: ['annual'],
      hint: t('Stable revenue: in none of the last years revenue fell by more than the allowed drop'),
      params: [
        yearsParam(),
        { key: 'maxAnnualDropPct', label: t('Yearly drop up to, %'), hint: t('The largest fall of one year that is still fine'), kind: 'number', default: 10, presets: [5, 10], min: 0, step: 1 },
        { key: 'maxCoeffOfVariationPct', label: t('Variation up to, %'), hint: t('Also ask that revenue swings around its average by at most this (standard deviation over the mean); off = not asked'), kind: 'optional-number', default: null, onValue: 15, unit: '%', step: 1 },
      ],
      text: (q) => t('Stable revenue {n}Y', { n: yearsOf(q.lookbackYears) }),
    }, (p, q) => onAnnual(p, (a) => {
      const n = yearsOf(q.lookbackYears);
      const r = firstN(a.revenue, n + 1);
      if (!r || r.some((v) => v <= 0)) return { state: 'missing', missing: [t('Revenue {n}Y', { n })] };
      const drop = num(q.maxAnnualDropPct, 10);
      for (let i = 0; i < n; i += 1) if ((yoyPct(r[i], r[i + 1]) as number) < -drop) return { state: 'fail' };
      if (on(q.maxCoeffOfVariationPct)) return { state: (covPct(r.slice(0, n)) ?? Infinity) <= q.maxCoeffOfVariationPct ? 'match' : 'fail' };
      return { state: 'match' };
    })),
    make({
      key: 'fcf_growth', label: t('FCF growth'), group: 'fundamentals', needs: ['annual'],
      hint: t('FCF growth: free cash flow (cash from operations minus capital spending) of the last fiscal year against the year before, and its yearly growth over 3 years'),
      params: growthParams().concat([
        { key: 'requirePositiveFcf', label: t('FCF above 0'), hint: t('Ask for a positive free cash flow in the last fiscal year'), kind: 'boolean', default: true },
        { key: 'minFcfToNetIncome', label: t('FCF to net income at least'), hint: t('Also ask that free cash flow is at least this part of net income (0.8 = 80%); off = not asked'), kind: 'optional-number', default: null, onValue: 0.8, step: 0.1 },
      ]),
      text: (q) => t('FCF growth 1Y >= {a}%, 3Y >= {b}%', { a: num(q.minYoYGrowthPct, 5), b: num(q.minCagr3YPct, 5) }),
    }, (p, q) => onAnnual(p, (a) => {
      const f0 = val(a.fcf, 0), f1 = val(a.fcf, 1), f3 = val(a.fcf, 3);
      if (f0 === null || f1 === null || f3 === null) return { state: 'missing', missing: [t('FCF {n}Y', { n: 3 })] };
      // growth from a base at or below zero is a false part, never an unknown one
      const parts: Array<[string, boolean | null]> = [
        [t('FCF {n}Y', { n: 1 }), f1 > 0 && (yoyPct(f0, f1) as number) >= num(q.minYoYGrowthPct, 5)],
        [t('FCF {n}Y', { n: 3 }), f0 > 0 && f3 > 0 && (cagrPct(f0, f3, 3) as number) >= num(q.minCagr3YPct, 5)],
      ];
      if (q.requirePositiveFcf !== false) parts.push([t('FCF above 0'), f0 > 0]);
      if (on(q.minFcfToNetIncome)) {
        const ni = val(a.netIncome, 0);
        parts.push([t('Net income'), ni === null ? null : ni > 0 && f0 / ni >= q.minFcfToNetIncome]);
      }
      return byParts(parts);
    })),
    make({
      key: 'stable_fcf', label: t('Stable FCF'), group: 'fundamentals', needs: ['annual'],
      hint: t('Stable FCF: free cash flow above 0 in each of the last years and never down from its best year by more than the allowed drawdown'),
      params: [
        yearsParam(),
        { key: 'maxDrawdownPct', label: t('Drawdown up to, %'), hint: t('The largest fall from the best year so far that is still fine'), kind: 'number', default: 50, min: 0, step: 1 },
      ],
      text: (q) => t('Stable FCF {n}Y', { n: yearsOf(q.lookbackYears) }),
    }, (p, q) => onAnnual(p, (a) => {
      const n = yearsOf(q.lookbackYears);
      const f = firstN(a.fcf, n);
      if (!f) return { state: 'missing', missing: [t('FCF {n}Y', { n })] };
      return { state: f.every((v) => v > 0) && drawdownPct(f.slice().reverse()) <= num(q.maxDrawdownPct, 50) ? 'match' : 'fail' };
    })),
    make({
      key: 'fundamental_dividend_trap', label: t('Fundamental dividend trap'), group: 'fundamentals', needs: ['criteria', 'annual'],
      hint: t('Fundamental dividend trap: a dividend payer with at least the chosen number of 4 warning signs: the dividend stopped growing, more is paid out than earned, interest is poorly covered, net debt grows'),
      params: [
        { key: 'maxDividendGrowth3YPct', label: t('Dividend growth 3Y up to, %'), hint: t('Sign 1: the 3-year dividend growth of Stocks is at or below this'), kind: 'number', default: 0, unit: '%', step: 1 },
        { key: 'minPayoutPct', label: t('Payout above, %'), hint: t('Sign 2: dividends take more than this share of free cash flow (of FFO for REITs, of net income for banks, insurers, utilities and BDCs)'), kind: 'number', default: 100, presets: [85, 100], min: 0, step: 1 },
        { key: 'maxInterestCoverage', label: t('Interest coverage below'), hint: t('Sign 3: EBIT covers the interest expense fewer times than this'), kind: 'number', default: 3, min: 0, step: 0.5 },
        { key: 'minNetDebtGrowth3YPct', label: t('Net debt growth 3Y from, %'), hint: t('Sign 4: debt minus cash grew by at least this over 3 fiscal years'), kind: 'number', default: 10, unit: '%', step: 1 },
        { key: 'minSignals', label: t('Signs needed'), hint: t('How many of the 4 signs make a trap'), kind: 'number', default: 2, presets: [1, 2, 3, 4], min: 1, max: 4, step: 1 },
      ],
      text: () => t('Fundamental dividend trap'),
    }, (p, q) => {
      if (kindOf(p) !== 'stock') return { state: 'fail' }; // a fund is not a fundamental trap, so No Dividends Trap keeps it
      const raw = p.fields.dividend_amount;
      const div = typeof raw === 'number' ? raw : Number(raw ?? 0);
      if (!(div > 0)) return { state: 'fail' };
      const sign = (name: string, v: number | undefined | null, test: (x: number) => boolean): [string, boolean | null] => [name, v === undefined || v === null ? null : test(v)];
      const a = p.annual;
      const d0 = val(a?.debt, 0), c0 = val(a?.cash, 0), d3 = val(a?.debt, 3), c3 = val(a?.cash, 3);
      const nd = d0 === null || c0 === null || d3 === null || c3 === null ? null : { now: d0 - c0, before: d3 - c3 };
      const growth = num(q.minNetDebtGrowth3YPct, 10);
      const signals = [
        sign(t('Dividend growth 3Y'), field(p, 'dividendGrowth3y'), (v) => v <= num(q.maxDividendGrowth3YPct, 0)),
        sign(t('Payout'), field(p, 'payoutForType'), (v) => v > num(q.minPayoutPct, 100)),
        sign(t('Interest coverage'), interestCoverageOf(p), (v) => v < num(q.maxInterestCoverage, 3)),
        [t('Net debt 3Y'), nd === null ? null : nd.now > 0 && (nd.before <= 0 || (nd.now / nd.before - 1) * 100 >= growth)] as [string, boolean | null],
      ];
      const need = num(q.minSignals, 2);
      const yes = signals.filter(([, v]) => v === true).length;
      const unknown = signals.filter(([, v]) => v === null).map(([name]) => name);
      if (yes >= need) return { state: 'match' };
      if (yes + unknown.length < need) return { state: 'fail' };
      return { state: 'missing', missing: unknown };
    }),
    // the Hamlin dividend growth conditions (owner 2026-12-20), one rule each, to be joined in a screen as the owner likes
    make({
      key: 'dividend_yield_vs_spy', label: t('Dividend yield vs SPY'), group: 'dividends', needs: ['criteria'],
      hint: t('Dividend yield vs SPY: the dividend yield is at least the chosen multiple of the SPY yield (the ETFs hub) and at most the upper limit, which catches yield traps; a REIT may go above the limit'),
      params: [
        { key: 'minSpyMultiple', label: t('Times SPY at least'), hint: t('The yield must be at least this many times the SPY dividend yield'), kind: 'number', default: 2, presets: [1.5, 2], unit: '×', min: 0, step: 0.1 },
        { key: 'maxYieldPct', label: t('Yield up to, %'), hint: t('Also ask that the yield is at most this: a very high yield is often a trap; off = not asked'), kind: 'optional-number', default: 5, onValue: 5, unit: '%', step: 0.5 },
        { key: 'reitNoMax', label: t('REIT above the limit'), hint: t('A REIT pays out most of its income by law, so its yield may be above the upper limit'), kind: 'boolean', default: true },
      ],
      text: (q) => {
        const s = t('Yield >= {n}× SPY', { n: num(q.minSpyMultiple, 2) });
        return on(q.maxYieldPct) ? s + t(', <= {n}%', { n: q.maxYieldPct }) : s;
      },
    }, (p, q) => {
      const y = field(p, 'dividendYield');
      if (y === undefined) return { state: 'missing', missing: [t('Dividend yield')] };
      const spy = p.buy?.spyYield;
      const parts: Array<[string, boolean | null]> = [[t('SPY dividend yield'), spy === undefined ? null : y >= num(q.minSpyMultiple, 2) * spy]];
      const capped = on(q.maxYieldPct) && !(fieldText(p, 'businessType') === 'reit' && q.reitNoMax !== false);
      if (capped) parts.push([t('Dividend yield'), y <= (q.maxYieldPct as number)]);
      return byParts(parts);
    }),
    make({
      key: 'dividend_growth_5y', label: t('Dividend growth 5Y'), group: 'dividends', needs: ['criteria'],
      hint: t('Dividend growth 5Y: the dividend per share grew at least this much a year over 5 years (Stocks), at least the inflation'),
      params: [{ key: 'minGrowth5YPct', label: t('Growth 5Y at least, %'), hint: t('Yearly dividend growth over 5 years: 3 is about the inflation, 6 to 9 is the ideal'), kind: 'number', default: 3, presets: [3, 6], unit: '%', step: 0.5 }],
      text: (q) => t('Dividend growth 5Y >= {n}%', { n: num(q.minGrowth5YPct, 3) }),
    }, (p, q) => byParts([[t('Dividend growth 5Y'), atLeast(field(p, 'dividendGrowth5y') ?? null, num(q.minGrowth5YPct, 3))]])),
    make({
      key: 'chowder_number', label: t('Chowder number'), group: 'dividends', needs: ['criteria'],
      hint: t('Chowder number: the dividend yield plus the 5-year dividend growth (Stocks) is at least this, for example 3% yield and 7% growth make 10'),
      params: [{ key: 'minChowder', label: t('Chowder at least'), hint: t('Yield plus 5-year dividend growth, in points: 10 is the bar, 12 and more is better'), kind: 'number', default: 10, presets: [10, 12], step: 0.5 }],
      text: (q) => t('Chowder >= {n}', { n: num(q.minChowder, 10) }),
    }, (p, q) => byParts([[t('Chowder number'), atLeast(field(p, 'chowder5y') ?? null, num(q.minChowder, 10))]])),
    make({
      key: 'fcf_covers_dividend', label: t('FCF covers dividend'), group: 'dividends', needs: ['criteria'],
      hint: t('FCF covers dividend: free cash flow is at least this many times the dividends, so 1.5x means at most 67% of it is paid out. Stocks judges each business by its own payout: net income for banks, insurers, utilities and BDCs, FFO for REITs'),
      params: [{ key: 'minCoverage', label: t('Covered at least, times'), hint: t('Cash flow over the dividends: 1.5 leaves a margin for growth and bad years'), kind: 'number', default: 1.5, presets: [1.5, 2], unit: '×', min: 0.1, step: 0.1 }],
      text: (q) => t('FCF covers dividend >= {n}×', { n: num(q.minCoverage, 1.5) }),
    }, (p, q) => {
      const payout = field(p, 'payoutForType');
      return byParts([[t('Payout for the business type'), payout === undefined ? null : payout > 0 && 100 / payout >= num(q.minCoverage, 1.5)]]);
    }),
    make({
      key: 'low_debt', label: t('Low debt'), group: 'fundamentals', needs: ['criteria', 'annual'],
      hint: t('Low debt: net debt to EBITDA below the first number (Stocks) or net debt to capital below the second (the last fiscal year: debt minus cash over that plus equity); either one is enough, for banks and insurers often only the second exists'),
      params: [
        { key: 'maxNetDebtToEbitda', label: t('Net debt / EBITDA below'), hint: t('Years of EBITDA that would repay the net debt'), kind: 'number', default: 2, presets: [1, 2], unit: '×', min: 0, step: 0.5 },
        { key: 'maxNetDebtToCapitalPct', label: t('Net debt / capital below, %'), hint: t('Also pass when net debt is below this share of net debt plus equity; off = not asked'), kind: 'optional-number', default: 50, onValue: 50, unit: '%', step: 5 },
      ],
      text: (q) => {
        const s = t('Net debt / EBITDA < {n}', { n: num(q.maxNetDebtToEbitda, 2) });
        return on(q.maxNetDebtToCapitalPct) ? s + t(' or / capital < {n}%', { n: q.maxNetDebtToCapitalPct }) : s;
      },
    }, (p, q) => {
      const na = notStock(p);
      if (na) return na;
      const ebitda = netDebtToEbitdaOf(p);
      const parts: Array<[string, boolean | null]> = [[t('Net debt / EBITDA'), ebitda === undefined ? null : ebitda < num(q.maxNetDebtToEbitda, 2)]];
      if (on(q.maxNetDebtToCapitalPct)) { const cap = netDebtToCapitalPct(p.annual); parts.push([t('Net debt / capital'), cap === null ? null : cap < q.maxNetDebtToCapitalPct]); }
      // either part is enough: a true part matches, else an unknown part leaves it missing, else it fails
      if (parts.some(([, v]) => v === true)) return { state: 'match' };
      const unknown = parts.filter(([, v]) => v === null).map(([name]) => name);
      return unknown.length ? { state: 'missing', missing: unknown } : { state: 'fail' };
    }),
    make({
      key: 'roe_avg', label: t('ROE average'), group: 'fundamentals', needs: ['annual'],
      hint: t('ROE average: net income over the equity at the end of each of the last fiscal years, averaged, is at least this; a year with equity at or below 0 leaves it without a value'),
      params: [
        yearsParam(),
        { key: 'minRoePct', label: t('ROE at least, %'), hint: t('Low teens or higher is a sign of a good business: 12 or 13'), kind: 'number', default: 12, presets: [12, 15], unit: '%', step: 1 },
      ],
      text: (q) => t('ROE {n}Y avg >= {m}%', { n: yearsOf(q.lookbackYears), m: num(q.minRoePct, 12) }),
    }, (p, q) => onAnnual(p, (a) => {
      const n = yearsOf(q.lookbackYears);
      const avg = roeAvgPct(a, n);
      return byParts([[t('ROE {n}Y', { n }), atLeast(avg, num(q.minRoePct, 12))]]);
    })),
    make({
      key: 'roic_min', label: t('ROIC at least'), group: 'fundamentals', needs: ['annual'],
      hint: t('ROIC at least: the operating income after tax over debt plus equity less cash, of the latest fiscal year, is at least this; a stock with a gap or no capital is no data'),
      params: [{ key: 'minRoicPct', label: t('ROIC at least, %'), hint: t('Return on the capital the business runs on: 10 is a good business, 15 is a strong one'), kind: 'number', default: 10, presets: [10, 15], unit: '%', step: 1 }],
      text: (q) => t('ROIC >= {n}%', { n: num(q.minRoicPct, 10) }),
    }, (p, q) => onAnnual(p, (a) => byParts([[t('ROIC'), atLeast(roicPct(a), num(q.minRoicPct, 10))]]))),
    make({
      key: 'true_net_buyback', label: t('True net buyback'), group: 'fundamentals', needs: ['annual'],
      hint: t('True net buyback: the diluted share count fell, or at least did not grow, over the last 1 and 5 fiscal years, so buybacks beat new shares and stock pay; a stock without the counts is no data'),
      params: [{ key: 'maxSharesChangePct', label: t('Share change up to, %'), hint: t('The most the diluted share count may have changed over 1 and over 5 years: 0 means it must not have grown, a negative number asks for a fall'), kind: 'number', default: 0, presets: [0, -2], unit: '%', step: 0.5 }],
      text: (q) => t('Share change 1Y and 5Y <= {n}%', { n: num(q.maxSharesChangePct, 0) }),
    }, (p, q) => onAnnual(p, (a) => {
      const max = num(q.maxSharesChangePct, 0);
      const one = sharesChangePct(a, 1), five = sharesChangePct(a, 5);
      return byParts([[t('Share change 1Y'), one === null ? null : one <= max], [t('Share change 5Y'), five === null ? null : five <= max]]);
    })),
    make({
      key: 'shareholder_yield_min', label: t('Shareholder yield at least'), group: 'dividends', needs: ['criteria', 'annual'],
      hint: t('Shareholder yield at least: the dividend yield plus the fall of the diluted share count over the last fiscal year (net of new shares and stock pay) is at least this; a stock without the yield or the counts is no data'),
      params: [{ key: 'minShareholderYieldPct', label: t('Shareholder yield at least, %'), hint: t('Dividend yield plus the net buyback yield, the fall of the diluted share count in the last fiscal year: 4 is the bar'), kind: 'number', default: 4, presets: [4, 6], unit: '%', step: 0.5 }],
      text: (q) => t('Shareholder yield >= {n}%', { n: num(q.minShareholderYieldPct, 4) }),
    }, (p, q) => onAnnual(p, (a) => {
      const change = sharesChangePct(a, 1), y = field(p, 'dividendYield');
      const missing = [change === null ? t('Share change 1Y') : '', y === undefined ? t('Dividend yield') : ''].filter(Boolean);
      if (change === null || y === undefined) return { state: 'missing', missing };
      return byParts([[t('Shareholder yield'), y - change >= num(q.minShareholderYieldPct, 4)]]);
    })),
    make({
      key: 'market_cap_min', label: t('Market cap at least'), group: 'fundamentals', needs: ['criteria'],
      hint: t('Market cap at least: the company is worth at least this many billions of dollars (Stocks), a stand-in for a large and mid cap index such as the Russell 1000'),
      params: [{ key: 'minMarketCapB', label: t('Market cap at least, $B'), hint: t('Market value of all shares in billions of dollars'), kind: 'number', default: 5, presets: [2, 5, 10], unit: '$B', min: 0, step: 1 }],
      text: (q) => t('Market cap >= ${n}B', { n: num(q.minMarketCapB, 5) }),
    }, (p, q) => {
      const cap = field(p, 'marketCap');
      return byParts([[t('Market cap'), cap === undefined ? null : cap >= num(q.minMarketCapB, 5) * 1e9]]);
    }),
    // the atoms of the Bahnsen method (owner 2026-12-20): one rule each, a ready screen per rule (app/screens.ts)
    make({
      key: 'payout_ratio_max', label: t('Payout ratio up to'), group: 'dividends', needs: ['criteria'],
      hint: t('Payout ratio up to: dividends take at most this share of net income (Stocks); no value = no data, never a fail'),
      params: [{ key: 'maxPayoutPct', label: t('Payout up to, %'), hint: t('Dividends take at most this share of net income (Stocks): 75 leaves a margin'), kind: 'number', default: 75, presets: [60, 75], unit: '%', min: 0, step: 1 }],
      text: (q) => t('Payout <= {n}%', { n: num(q.maxPayoutPct, 75) }),
    }, (p, q) => { const v = field(p, 'payoutRatio'); return byParts([[t('Payout ratio'), v === undefined ? null : v <= num(q.maxPayoutPct, 75)]]); }),
    make({
      key: 'net_debt_to_ebitda_max', label: t('Net debt / EBITDA up to'), group: 'fundamentals', needs: ['criteria'],
      hint: t('Net debt / EBITDA up to: years of EBITDA that would repay the net debt (Stocks) are at most this; a fund has none, a stock without the number is no data'),
      params: [{ key: 'maxNetDebtToEbitda', label: t('Net debt / EBITDA up to'), hint: t('Years of EBITDA that would repay the net debt: 3 is conservative'), kind: 'number', default: 3, presets: [2, 3], unit: '×', min: 0, step: 0.5 }],
      text: (q) => t('Net debt / EBITDA <= {n}', { n: num(q.maxNetDebtToEbitda, 3) }),
    }, (p, q) => {
      const na = notStock(p);
      if (na) return na;
      const v = netDebtToEbitdaOf(p);
      return byParts([[t('Net debt / EBITDA'), v === undefined ? null : v <= num(q.maxNetDebtToEbitda, 3)]]);
    }),
    make({
      key: 'interest_coverage_min', label: t('Interest coverage at least'), group: 'fundamentals', needs: ['criteria'],
      hint: t('Interest coverage at least: EBIT covers the interest expense at least this many times (Stocks); a stock without the number is no data'),
      params: [{ key: 'minInterestCoverage', label: t('Interest coverage at least'), hint: t('EBIT over the interest expense, in times: 5 is a safe margin'), kind: 'number', default: 5, presets: [3, 5], unit: '×', min: 0, step: 0.5 }],
      text: (q) => t('Interest coverage >= {n}×', { n: num(q.minInterestCoverage, 5) }),
    }, (p, q) => { const v = interestCoverageOf(p); return byParts([[t('Interest coverage'), v === undefined ? null : v >= num(q.minInterestCoverage, 5)]]); }),
    make({
      key: 'forward_pe_max', label: t('Forward P/E up to'), group: 'fundamentals', needs: ['criteria'],
      hint: t('Forward P/E up to: the price over the earnings expected next year (Stocks) is at most this; a fund, a stock without the number or with a loss (no positive P/E) is no data'),
      params: [{ key: 'maxForwardPe', label: t('Forward P/E up to'), hint: t('Price over the expected earnings: 18 is a fair price for a steady business'), kind: 'number', default: 18, presets: [18, 25], unit: '×', min: 0, step: 1 }],
      text: (q) => t('Forward P/E <= {n}', { n: num(q.maxForwardPe, 18) }),
    }, (p, q) => { const v = field(p, 'forwardPe'); return byParts([[t('Forward P/E'), v === undefined || v <= 0 ? null : v <= num(q.maxForwardPe, 18)]]); }),
    make({
      key: 'low_beta', label: t('Low beta'), group: 'fundamentals', needs: [],
      hint: t('Low beta: the beta of the security (the betas read once a day from Fidelity) is at most this; a row without a beta is no data'),
      params: [{ key: 'maxBeta', label: t('Beta up to'), hint: t('Below 1 moves less than the market: 0.85 is a calm holding'), kind: 'number', default: 0.85, presets: [0.85, 1], min: 0, step: 0.05 }],
      text: (q) => t('Beta <= {n}', { n: num(q.maxBeta, 0.85) }),
    }, (p, q) => byParts([[t('Beta'), p.beta === undefined ? null : p.beta <= num(q.maxBeta, 0.85)]])),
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
