/// <reference types="bun" />
// The named rules of the screener (plan composable-screener, step 3); every symbol and number is made up
import { beforeAll, expect, test } from 'bun:test';
import { loadRu } from './i18n';
import { RU } from './i18n/ru';
import { buildRegistry, defaultParams, namedRules, ruleLabel, treeNeeds, DIVIDEND_STREAK_YEARS_KEPT, namedRule } from './screen-predicates';
import { evaluateFilterTree, type FilterParams, type FilterRuleNode, type RuleResult } from '../../shared/filter-tree';
import type { Position } from '../../shared/model';
import type { SymbolCandles } from '../../shared/price-candles';

beforeAll(() => loadRu());

const reg = buildRegistry({ typed: [], types: {}, label: (k) => k });
const base = (over: Record<string, unknown> = {}): Position =>
  ({ account: 'T0000001', kind: 'position', symbol: 'X', description: 'DEMO CORP COM', quantity: 1, currentValue: 100, securityType: 'Equity', fields: {}, ...over }) as unknown as Position;
const buy = (fields: Record<string, string | number>): Partial<Position> => ({ buy: { source: 'stocks', fields, flags: '', stops: '', tags: '', asOf: '', defs: [], stopDefs: [] } as unknown as Position['buy'] });
const run = (key: string, p: Position, params: FilterParams = {}) => reg[key]!.evaluate(p, params);

test('drips: a dividend and DRIP $ above 0', () => {
  const drip = (usd: number | null) => ({ dripAdj: usd === null ? null : { shares: 0.1, usd } });
  expect(run('drips', base({ fields: { dividend_amount: 0.5 }, ...drip(3) })).state).toBe('match');
  expect(run('drips', base({ fields: {}, ...drip(3) })).state).toBe('fail');
  expect(run('drips', base({ fields: { dividend_amount: 0.5 }, ...drip(null) })).state).toBe('fail');
});

test('dividends_trap: rate above and total below, missing only when the rate passes and Total % is empty', () => {
  const tr = (distRate: number, totalGlPct?: number) => base({ distRate, totalGlPct });
  expect(run('dividends_trap', tr(9, -20)).state).toBe('match');
  expect(run('dividends_trap', tr(9, -5)).state).toBe('fail');
  expect(run('dividends_trap', tr(3, undefined)).state).toBe('fail');
  expect(run('dividends_trap', tr(9, undefined))).toEqual({ state: 'missing', missing: ['Total %'] });
  expect(run('dividends_trap', tr(9, -20), { minDistRatePct: 10 }).state).toBe('fail');
});

test('dividend_growth: streak, optional growth and payout parts, the years kept by Stocks', () => {
  const g = (f: Record<string, number>) => base(buy(f));
  expect(run('dividend_growth', g({ dividendStreak: 29 }), { minConsecutiveYears: 25 }).state).toBe('match');
  expect(run('dividend_growth', g({ dividendStreak: 12 }), { minConsecutiveYears: 25 }).state).toBe('fail');
  expect(run('dividend_growth', base(), { minConsecutiveYears: 10 })).toEqual({ state: 'missing', missing: ['Dividend streak'] });
  expect(run('dividend_growth', g({ dividendStreak: 40 }), { minConsecutiveYears: 50 })).toEqual({ state: 'missing', missing: ['Dividend streak above 29 years: Stocks keeps 30 years of dividends'] });
  expect(DIVIDEND_STREAK_YEARS_KEPT).toBe(29);
  expect(run('dividend_growth', g({ dividendStreak: 12, dividendGrowth5y: 3 }), { minConsecutiveYears: 10, minGrowth5YPct: 5 }).state).toBe('fail');
  expect(run('dividend_growth', g({ dividendStreak: 12 }), { minConsecutiveYears: 10, maxPayoutRatioPct: 75 })).toEqual({ state: 'missing', missing: ['Payout ratio'] });
  expect(run('dividend_growth', g({ dividendStreak: 5 }), { minConsecutiveYears: 10, maxPayoutRatioPct: 75 }).state).toBe('fail'); // a false part wins
  expect(run('dividend_growth', g({ dividendStreak: 12 })).state).toBe('match'); // no params: the default 10 years
});

test('k1_partnership: by the hub name, the description and the tax form', () => {
  expect(run('k1_partnership', base(buy({ name: 'MPLX LP' }))).state).toBe('match');
  expect(run('k1_partnership', base({ description: 'COCA COLA CO COM' })).state).toBe('fail');
  expect(run('k1_partnership', base({ description: 'DEMO PARTNERS L P COM UNIT' })).state).toBe('match');
  expect(run('k1_partnership', base({ description: 'DEMO PARTNERS L P COM UNIT', ...buy({ taxForm: '1099' }) })).state).toBe('fail');
});

test('a negated rule with no data is missing, so it is in neither list', () => {
  const tree = { id: 'n0', kind: 'group' as const, combinator: 'AND' as const, children: [{ ...namedRule('n1', 'dividend_growth', true) }] };
  expect(evaluateFilterTree(tree, base(), reg).state).toBe('missing');
});

const cs = (m: [number, number][]) => ({ M: m.map((x, i) => [`2026-0${i + 1}-01`, x[0], x[1], x[1]]) } as unknown as SymbolCandles);

test('structure rules read the candles of the timeframe; no entry is missing; swings is missing with the reason', () => {
  const p = base({ candles: cs([[10, 11], [9.9, 11.2], [9.85, 11.1]]) });
  expect(run('steady_consolidation', p).state).toBe('match');
  expect(run('steady_consolidation', p, { maxRangePct: 10 }).state).toBe('fail');
  expect(run('uptrend_hh_hl', p).state).toBe('fail');
  expect(run('uptrend_hh_hl', base())).toEqual({ state: 'missing', missing: ['Candles M'] });
  expect(run('uptrend_hh_hl', p, { timeframe: 'W' })).toEqual({ state: 'missing', missing: ['Candles W'] });
  expect(run('downtrend_lh_ll', p, { basis: 'swings' })).toEqual({ state: 'missing', missing: ['Needs the weekly bar files: later'] });
});

test('ruleLabel and the needs of a tree', () => {
  const rule = (key: string, params?: FilterParams): FilterRuleNode => ({ id: 'n1', kind: 'rule', predicateKey: key, ...(params ? { params } : {}) });
  const lab = (r: FilterRuleNode) => ruleLabel(r, (k) => k);
  expect(lab(rule('dividend_growth', { minConsecutiveYears: 25 }))).toBe('Dividend growth >= 25y');
  expect(lab(rule('dividend_growth', { minConsecutiveYears: 25, minGrowth5YPct: 5 }))).toBe('Dividend growth >= 25y, 5Y growth >= 5%');
  expect(lab(rule('dividend_growth', { minConsecutiveYears: 25, maxPayoutRatioPct: 75 }))).toBe('Dividend growth >= 25y, payout <= 75%');
  expect(lab(rule('dividends_trap'))).toBe('Dividends Trap');
  expect(lab(rule('dividends_trap', { minDistRatePct: 9 }))).toBe('Dividends Trap (rate >9, total <-10)');
  expect(lab(rule('steady_consolidation', { timeframe: 'Q' }))).toBe('Steady consolidation (Q)');
  expect(lab(rule('nope'))).toBe('nope');
  const group = { id: 'n0', kind: 'group' as const, combinator: 'OR' as const, children: [rule('uptrend_hh_hl'), rule('k1_partnership'), rule('uptrend_hh_hl'), rule('drips')] };
  expect(treeNeeds(group)).toEqual(['candles', 'criteria']);
});

test('every rule and param has hints, Russian lines, and defaults for the params that are not optional', () => {
  // the quality rules build their words from the criteria table (quality-rules.test.ts)
  const rules = namedRules().filter((r) => r.group !== 'quality');
  expect(rules.map((r) => r.key)).toEqual(['drips', 'dividends_trap', 'k1_partnership', 'dividend_growth', 'uptrend_hh_hl', 'downtrend_lh_ll', 'steady_consolidation', 'revenue_growth', 'stable_revenue', 'fcf_growth', 'stable_fcf', 'fundamental_dividend_trap', 'dividend_yield_vs_spy', 'dividend_growth_5y', 'chowder_number', 'fcf_covers_dividend', 'low_debt', 'roe_avg', 'roic_min', 'true_net_buyback', 'shareholder_yield_min', 'market_cap_min', 'payout_ratio_max', 'net_debt_to_ebitda_max', 'interest_coverage_min', 'forward_pe_max', 'low_beta']);
  rules.forEach((r) => {
    expect(r.hint.length).toBeGreaterThan(0);
    expect(RU[r.label]).toBeTruthy();
    expect(RU[r.hint]).toBeTruthy();
    r.params.forEach((d) => { expect(RU[d.label]).toBeTruthy(); expect(RU[d.hint]).toBeTruthy(); if (d.kind !== 'optional-number') expect(d.default).not.toBeNull(); });
  });
  expect(defaultParams(rules.find((r) => r.key === 'dividend_growth')!)).toEqual({ minConsecutiveYears: 10 });
  const dg = rules.find((r) => r.key === 'dividend_growth')!.params[0]!;
  expect(dg.offReason!(50)).toBe('Needs 60 years of dividends from Stocks: later');
  expect(dg.offReason!(25)).toBeNull();
  expect(rules.find((r) => r.key === 'uptrend_hh_hl')!.params[1]!.offReason!('swings')).toBe('Needs the weekly bar files: later');
});

// ---- the fundamentals rules (step 4): annual numbers newest first, every number made up ----

const nulls = (n: number): null[] => Array.from({ length: n }, () => null);
/** a stock with these annual columns (newest first); a missing column is nulls as long as the longest */
const annual = (a: { revenue?: Array<number | null>; fcf?: Array<number | null>; netIncome?: Array<number | null>; debt?: Array<number | null>; cash?: Array<number | null>; equity?: Array<number | null>; operatingIncome?: Array<number | null>; taxRate?: Array<number | null>; sharesDiluted?: Array<number | null> }, over: Record<string, unknown> = {}): Position => {
  const n = Math.max(...[a.revenue, a.fcf, a.netIncome, a.debt, a.cash, a.equity, a.operatingIncome, a.taxRate].map((x) => (x ? x.length : 0)));
  return base({ annual: { end: nulls(n).map((_x, i) => `${2025 - i}-12-31`), revenue: a.revenue ?? nulls(n), fcf: a.fcf ?? nulls(n), netIncome: a.netIncome ?? nulls(n), debt: a.debt ?? nulls(n), cash: a.cash ?? nulls(n), equity: a.equity ?? nulls(n), operatingIncome: a.operatingIncome ?? nulls(n), taxRate: a.taxRate ?? nulls(n), sharesDiluted: a.sharesDiluted ?? [] }, ...over });
};
const FUND = base({ securityType: 'Exchange Traded', description: 'DEMO FUND ETF', fields: { dividend_amount: 1 } });
const NA: RuleResult = { state: 'missing', missing: ['Fundamentals: not applicable to funds'] };

test('revenue_growth: 1Y and 3Y growth; a short history is missing that part; a fund is not applicable', () => {
  expect(run('revenue_growth', annual({ revenue: [133.1, 121, 110, 100] })).state).toBe('match');
  expect(run('revenue_growth', annual({ revenue: [104, 100, 95, 90] })).state).toBe('fail');
  expect(run('revenue_growth', annual({ revenue: [110, 100] }))).toEqual({ state: 'missing', missing: ['Revenue 3Y'] });
  expect(run('revenue_growth', FUND)).toEqual(NA);
  expect(run('revenue_growth', base())).toEqual({ state: 'missing', missing: ['Annual numbers'] });
});

test('stable_revenue: no year down by more than the drop; the optional variation', () => {
  expect(run('stable_revenue', annual({ revenue: [100, 95, 100, 98, 97, 96] })).state).toBe('match');
  expect(run('stable_revenue', annual({ revenue: [100, 85, 100, 98, 97, 96] })).state).toBe('fail');
  expect(run('stable_revenue', annual({ revenue: [100, 95, 100, 98, 97] }))).toEqual({ state: 'missing', missing: ['Revenue 5Y'] });
  expect(run('stable_revenue', annual({ revenue: [100, 95, 100, 98, 97, 96] }), { maxCoeffOfVariationPct: 1 }).state).toBe('fail');
  expect(run('stable_revenue', annual({ revenue: [100, 95, 100, 98, 97, 96] }), { maxCoeffOfVariationPct: 15 }).state).toBe('match');
  expect(run('stable_revenue', FUND)).toEqual(NA);
});

test('fcf_growth: growth from a base at or below zero is false; the optional FCF to net income', () => {
  const f = [13.31, 12.1, 11, 10];
  expect(run('fcf_growth', annual({ fcf: f })).state).toBe('match');
  expect(run('fcf_growth', annual({ fcf: [13.31, -1, 11, 10] })).state).toBe('fail');
  expect(run('fcf_growth', annual({ fcf: [13.31, 12.1, null, null] }))).toEqual({ state: 'missing', missing: ['FCF 3Y'] });
  expect(run('fcf_growth', annual({ fcf: f, netIncome: [20, null, null, null] }), { minFcfToNetIncome: 0.8 }).state).toBe('fail');
  expect(run('fcf_growth', annual({ fcf: f, netIncome: [15, null, null, null] }), { minFcfToNetIncome: 0.8 }).state).toBe('match');
  expect(run('fcf_growth', annual({ fcf: f }), { minFcfToNetIncome: 0.8 })).toEqual({ state: 'missing', missing: ['Net income'] });
  expect(run('fcf_growth', FUND)).toEqual(NA);
});

test('stable_fcf: above 0 every year and a drawdown from the best year within the limit', () => {
  expect(run('stable_fcf', annual({ fcf: [9, 8, 10, 7, 6] })).state).toBe('match');
  expect(run('stable_fcf', annual({ fcf: [9, -1, 10, 7, 6] })).state).toBe('fail');
  expect(run('stable_fcf', annual({ fcf: [4, 8, 10, 7, 6] })).state).toBe('fail');
  expect(run('stable_fcf', annual({ fcf: [9, 8, 10, 7] }))).toEqual({ state: 'missing', missing: ['FCF 5Y'] });
  expect(run('stable_fcf', FUND)).toEqual(NA);
});

test('fundamental_dividend_trap: signals counted against the needed number, unknown ones decide missing', () => {
  const trap = (f: Record<string, number>, nd: [number, number] | null, dividend = 1): Position => {
    const p = nd ? annual({ debt: [nd[0] + 50, 0, 0, nd[1] + 50], cash: [50, 0, 0, 50] }) : base();
    return { ...p, ...buy(f), fields: { dividend_amount: dividend } } as Position;
  };
  expect(run('fundamental_dividend_trap', trap({ dividendGrowth3y: -2, payoutForType: 120, interestCoverage: 10 }, [100, 100])).state).toBe('match');
  expect(run('fundamental_dividend_trap', trap({ dividendGrowth3y: 5, payoutForType: 60, interestCoverage: 10 }, [100, 100])).state).toBe('fail');
  expect(run('fundamental_dividend_trap', trap({ dividendGrowth3y: -2 }, null))).toEqual({ state: 'missing', missing: ['Payout', 'Interest coverage', 'Net debt 3Y'] });
  expect(run('fundamental_dividend_trap', trap({ dividendGrowth3y: -2, payoutForType: 120, interestCoverage: 10 }, [100, 100], 0)).state).toBe('fail');
  // net debt grown 10% or more, or turned from net cash to net debt, is the fourth sign
  expect(run('fundamental_dividend_trap', trap({ dividendGrowth3y: 5, payoutForType: 60, interestCoverage: 2 }, [110, 100])).state).toBe('match');
  expect(run('fundamental_dividend_trap', trap({ dividendGrowth3y: 5, payoutForType: 60, interestCoverage: 2 }, [10, -5])).state).toBe('match');
  // four signs needed: one short is a fail
  expect(run('fundamental_dividend_trap', trap({ dividendGrowth3y: -2, payoutForType: 120, interestCoverage: 10 }, [100, 100]), { minSignals: 4 }).state).toBe('fail');
  expect(run('fundamental_dividend_trap', FUND)).toEqual({ state: 'fail' }); // a fund is not a fundamental trap
});

test('the fundamentals rules: labels in the formula, the annual feed as their need', () => {
  const rule = (key: string, params?: FilterParams): FilterRuleNode => ({ id: 'n1', kind: 'rule', predicateKey: key, ...(params ? { params } : {}) });
  const lab = (r: FilterRuleNode) => ruleLabel(r, (k) => k);
  expect(lab(rule('revenue_growth'))).toBe('Revenue growth 1Y >= 5%, 3Y >= 5%');
  expect(lab(rule('fcf_growth', { minYoYGrowthPct: 7 }))).toBe('FCF growth 1Y >= 7%, 3Y >= 5%');
  expect(lab(rule('stable_revenue', { lookbackYears: 10 }))).toBe('Stable revenue 10Y');
  expect(lab(rule('stable_fcf'))).toBe('Stable FCF 5Y');
  expect(lab(rule('fundamental_dividend_trap'))).toBe('Fundamental dividend trap');
  const group = { id: 'n0', kind: 'group' as const, combinator: 'OR' as const, children: [rule('stable_fcf'), rule('fundamental_dividend_trap')] };
  expect(treeNeeds(group)).toEqual(['annual', 'criteria']);
  // Market cap at least reads only the criteria file, it is in this group for the picker
  expect(namedRules().filter((r) => r.group === 'fundamentals' && !['market_cap_min', 'net_debt_to_ebitda_max', 'interest_coverage_min', 'forward_pe_max', 'low_beta'].includes(r.key)).every((r) => r.needs.indexOf('annual') >= 0)).toBe(true);
});

// ---- the Hamlin dividend growth rules (owner 2026-12-20), every number made up ----

const spyBuy = (fields: Record<string, string | number>, spyYield?: number): Partial<Position> =>
  ({ buy: { source: 'stocks', fields, flags: '', stops: '', tags: '', asOf: '', defs: [], stopDefs: [], ...(spyYield === undefined ? {} : { spyYield }) } as unknown as Position['buy'] });

test('dividend_yield_vs_spy: at least the multiple of SPY, at most the cap, a REIT above the cap when allowed', () => {
  const y = (dividendYield: number, spy?: number, businessType = 'regular') => base(spyBuy({ dividendYield, businessType }, spy));
  expect(run('dividend_yield_vs_spy', y(3, 1.2)).state).toBe('match');
  expect(run('dividend_yield_vs_spy', y(2.2, 1.2)).state).toBe('fail');
  expect(run('dividend_yield_vs_spy', y(6, 1.2)).state).toBe('fail');
  expect(run('dividend_yield_vs_spy', y(6, 1.2, 'reit')).state).toBe('match');
  expect(run('dividend_yield_vs_spy', y(6, 1.2, 'reit'), { reitNoMax: false }).state).toBe('fail');
  expect(run('dividend_yield_vs_spy', y(6, 1.2), { maxYieldPct: null as unknown as number }).state).toBe('match');
  expect(run('dividend_yield_vs_spy', y(2.2, 1.2), { minSpyMultiple: 1.5 }).state).toBe('match');
  expect(run('dividend_yield_vs_spy', y(3))).toEqual({ state: 'missing', missing: ['SPY dividend yield'] });
  expect(run('dividend_yield_vs_spy', y(7))).toEqual({ state: 'fail' }); // above the cap fails even without SPY
  expect(run('dividend_yield_vs_spy', base())).toEqual({ state: 'missing', missing: ['Dividend yield'] });
});

test('forward_pe_max reads forwardPe from the buy fields; none, a fund or a loss is no data', () => {
  const f = (fields: Record<string, number>) => base(buy(fields));
  expect(run('forward_pe_max', f({ forwardPe: 18 })).state).toBe('match');
  expect(run('forward_pe_max', f({ forwardPe: 18.5 })).state).toBe('fail');
  expect(run('forward_pe_max', f({ forwardPe: 22 }), { maxForwardPe: 25 }).state).toBe('match');
  expect(run('forward_pe_max', f({ forwardPe: -4 }))).toEqual({ state: 'missing', missing: ['Forward P/E'] });
  expect(run('forward_pe_max', base())).toEqual({ state: 'missing', missing: ['Forward P/E'] });
});

test('dividend_growth_5y, chowder_number, fcf_covers_dividend and market_cap_min read one criteria field each', () => {
  const f = (fields: Record<string, number>) => base(buy(fields));
  expect(run('dividend_growth_5y', f({ dividendGrowth5y: 3 })).state).toBe('match');
  expect(run('dividend_growth_5y', f({ dividendGrowth5y: 2.9 })).state).toBe('fail');
  expect(run('dividend_growth_5y', f({ dividendGrowth5y: 5 }), { minGrowth5YPct: 6 }).state).toBe('fail');
  expect(run('dividend_growth_5y', base())).toEqual({ state: 'missing', missing: ['Dividend growth 5Y'] });
  expect(run('chowder_number', f({ chowder5y: 10 })).state).toBe('match');
  expect(run('chowder_number', f({ chowder5y: 11 }), { minChowder: 12 }).state).toBe('fail');
  expect(run('chowder_number', base())).toEqual({ state: 'missing', missing: ['Chowder number'] });
  expect(run('fcf_covers_dividend', f({ payoutForType: 60 })).state).toBe('match');
  expect(run('fcf_covers_dividend', f({ payoutForType: 70 })).state).toBe('fail');
  expect(run('fcf_covers_dividend', f({ payoutForType: 45 }), { minCoverage: 2 }).state).toBe('match');
  expect(run('fcf_covers_dividend', base())).toEqual({ state: 'missing', missing: ['Payout for the business type'] });
  expect(run('market_cap_min', f({ marketCap: 6e9 })).state).toBe('match');
  expect(run('market_cap_min', f({ marketCap: 4e9 })).state).toBe('fail');
  expect(run('market_cap_min', f({ marketCap: 4e9 }), { minMarketCapB: 2 }).state).toBe('match');
  expect(run('market_cap_min', base())).toEqual({ state: 'missing', missing: ['Market cap'] });
});

test('low_debt: either net debt / EBITDA or net debt / capital is enough; a fund is not applicable', () => {
  const ld = (ndEbitda: number | null, debt: number | null, cash: number | null, equity: number | null) =>
    annual({ debt: [debt], cash: [cash], equity: [equity] }, ndEbitda === null ? {} : buy({ netDebtToEbitda: ndEbitda }));
  expect(run('low_debt', ld(1.5, null, null, null)).state).toBe('match');
  expect(run('low_debt', ld(3, 60, 10, 100)).state).toBe('match'); // 50 / 150 = 33%
  expect(run('low_debt', ld(3, 210, 10, 100)).state).toBe('fail'); // 200 / 300 = 67%
  expect(run('low_debt', ld(null, 60, 10, 100)).state).toBe('match');
  expect(run('low_debt', ld(null, 210, 10, 100))).toEqual({ state: 'missing', missing: ['Net debt / EBITDA'] }); // no part true, one unknown
  expect(run('low_debt', ld(2, 210, 10, 100)).state).toBe('fail'); // both known and both too high
  expect(run('low_debt', ld(3, null, null, null))).toEqual({ state: 'missing', missing: ['Net debt / capital'] });
  expect(run('low_debt', ld(3, 60, 10, 100), { maxNetDebtToCapitalPct: null as unknown as number }).state).toBe('fail');
  expect(run('low_debt', FUND)).toEqual(NA);
});

test('roic_min: operating income after tax over debt plus equity less cash of the latest year; a gap or no capital is no data', () => {
  const ok = { operatingIncome: [50], taxRate: [0.2], debt: [150], equity: [100], cash: [50] }; // 40 / 200 = 20%
  expect(run('roic_min', annual(ok)).state).toBe('match');
  expect(run('roic_min', annual(ok), { minRoicPct: 25 }).state).toBe('fail');
  expect(run('roic_min', annual({ ...ok, taxRate: [null] }))).toEqual({ state: 'missing', missing: ['ROIC'] });
  expect(run('roic_min', annual({ ...ok, equity: [-100], debt: [0] }))).toEqual({ state: 'missing', missing: ['ROIC'] });
  expect(run('roic_min', FUND)).toEqual(NA);
});

test('roe_avg: the average of net income over year-end equity; equity at or below 0 leaves no value', () => {
  expect(run('roe_avg', annual({ netIncome: [13, 12, 14, 11, 10], equity: [100, 100, 100, 100, 100] })).state).toBe('match'); // 12%
  expect(run('roe_avg', annual({ netIncome: [13, 12, 14, 11, 10], equity: [100, 100, 100, 100, 100] }), { minRoePct: 13 }).state).toBe('fail');
  expect(run('roe_avg', annual({ netIncome: [13, 12, 14, 11, 10], equity: [100, -5, 100, 100, 100] }))).toEqual({ state: 'missing', missing: ['ROE 5Y'] });
  expect(run('roe_avg', annual({ netIncome: [13, 12, 14], equity: [100, 100, 100] }), { lookbackYears: 3 }).state).toBe('match');
  expect(run('roe_avg', FUND)).toEqual(NA);
});

test('the labels of the Hamlin rules carry their numbers', () => {
  const lab = (key: string, params?: FilterParams) => ruleLabel({ id: 'n1', kind: 'rule', predicateKey: key, ...(params ? { params } : {}) }, (k) => k);
  expect(lab('dividend_yield_vs_spy')).toBe('Yield >= 2× SPY, <= 5%');
  expect(lab('dividend_yield_vs_spy', { maxYieldPct: null as unknown as number })).toBe('Yield >= 2× SPY');
  expect(lab('low_debt')).toBe('Net debt / EBITDA < 2 or / capital < 50%');
  expect(lab('roe_avg')).toBe('ROE 5Y avg >= 12%');
  expect(lab('roic_min')).toBe('ROIC >= 10%');
  expect(lab('forward_pe_max')).toBe('Forward P/E <= 18');
  expect(lab('market_cap_min', { minMarketCapB: 10 })).toBe('Market cap >= $10B');
  expect(treeNeeds({ id: 'n0', kind: 'group', combinator: 'AND', children: [namedRule('n1', 'low_debt'), namedRule('n2', 'roe_avg')] })).toEqual(['criteria', 'annual']);
});

test('payout_ratio_max: at most the share, no value is missing, the number is the param', () => {
  expect(run('payout_ratio_max', base(buy({ payoutRatio: 60 }))).state).toBe('match');
  expect(run('payout_ratio_max', base(buy({ payoutRatio: 75 }))).state).toBe('match');
  expect(run('payout_ratio_max', base(buy({ payoutRatio: 80 }))).state).toBe('fail');
  expect(run('payout_ratio_max', base(buy({ payoutRatio: 80 })), { maxPayoutPct: 90 }).state).toBe('match');
  expect(run('payout_ratio_max', base())).toEqual({ state: 'missing', missing: ['Payout ratio'] });
});

test('net_debt_to_ebitda_max: at most 3 by default, a fund is not applicable, no number is missing', () => {
  expect(run('net_debt_to_ebitda_max', base(buy({ netDebtToEbitda: 3 }))).state).toBe('match');
  expect(run('net_debt_to_ebitda_max', base(buy({ netDebtToEbitda: 3.5 }))).state).toBe('fail');
  expect(run('net_debt_to_ebitda_max', base(buy({ netDebtToEbitda: 3.5 })), { maxNetDebtToEbitda: 4 }).state).toBe('match');
  expect(run('net_debt_to_ebitda_max', base())).toEqual({ state: 'missing', missing: ['Net debt / EBITDA'] });
  expect(run('net_debt_to_ebitda_max', FUND).state).toBe('missing');
});

test('interest_coverage_min: at least 5 by default; the fundamental trap still reads the same number', () => {
  expect(run('interest_coverage_min', base(buy({ interestCoverage: 5 }))).state).toBe('match');
  expect(run('interest_coverage_min', base(buy({ interestCoverage: 4 }))).state).toBe('fail');
  expect(run('interest_coverage_min', base())).toEqual({ state: 'missing', missing: ['Interest coverage'] });
  // the trap: a payer with coverage 2 (below 3) and a payout above 100 is two signs
  const weak = base({ fields: { dividend_amount: 1 }, ...buy({ interestCoverage: 2, payoutForType: 120 }) });
  expect(run('fundamental_dividend_trap', weak).state).toBe('match');
});

test('low_beta: at most 0.85 by default; a row without a beta is no data', () => {
  expect(run('low_beta', base({ beta: 0.85 })).state).toBe('match');
  expect(run('low_beta', base({ beta: 1.2 })).state).toBe('fail');
  expect(run('low_beta', base({ beta: 1.2 }), { maxBeta: 1.5 }).state).toBe('match');
  expect(run('low_beta', base())).toEqual({ state: 'missing', missing: ['Beta'] });
});

test('true_net_buyback: the share count must not have grown over 1 and 5 years; a missing year is no data', () => {
  const AAA = annual({ sharesDiluted: [90, 92, 95, 98, 100, 105] }); // falling
  const BBB = annual({ sharesDiluted: [110, 105, 100, 100, 100, 100] }); // rising
  const CCC = annual({ revenue: [1] }); // no fiscalYears
  expect(run('true_net_buyback', AAA).state).toBe('match');
  expect(run('true_net_buyback', BBB).state).toBe('fail');
  expect(run('true_net_buyback', AAA, { maxSharesChangePct: -20 }).state).toBe('fail'); // -14.3% over 5 years
  expect(run('true_net_buyback', annual({ sharesDiluted: [90, 92, 95] }))).toEqual({ state: 'missing', missing: ['Share change 5Y'] });
  expect(run('true_net_buyback', CCC)).toEqual({ state: 'missing', missing: ['Share change 1Y', 'Share change 5Y'] });
  expect(run('true_net_buyback', FUND)).toEqual(NA);
});

test('shareholder_yield_min: the Stocks shareholderYield column against the bar; no value or no column is no data', () => {
  const AAA = annual({ revenue: [1] });
  const withYield = (p: Position, shareholderYield?: number | string): Position => ({ ...p, ...spyBuy(shareholderYield === undefined ? {} : { shareholderYield }) }) as Position;
  expect(run('shareholder_yield_min', withYield(AAA, 6)).state).toBe('match');
  expect(run('shareholder_yield_min', withYield(AAA, 4)).state).toBe('match'); // at the bar
  expect(run('shareholder_yield_min', withYield(AAA, 3.99)).state).toBe('fail');
  expect(run('shareholder_yield_min', withYield(AAA, -2)).state).toBe('fail');
  expect(run('shareholder_yield_min', withYield(AAA, 6), { minShareholderYieldPct: 7 }).state).toBe('fail');
  expect(run('shareholder_yield_min', withYield(AAA, ''))).toEqual({ state: 'missing', missing: ['Shareholder yield'] }); // null in the feed
  expect(run('shareholder_yield_min', withYield(AAA))).toEqual({ state: 'missing', missing: ['Shareholder yield'] }); // column absent
  expect(run('shareholder_yield_min', FUND)).toEqual({ state: 'missing', missing: ['Shareholder yield'] }); // a fund has no value
});

test('a dividend kept from an earlier view (no dividend_amount field) counts as the field does', () => {
  const signs = buy({ dividendGrowth3y: -2, payoutForType: 120, interestCoverage: 2 });
  const drip = { dripAdj: { shares: 0.1, usd: 3 } };
  [{ fields: { dividend_amount: 1 } }, { fields: {}, dividendAmount: 1 }].forEach((d) => {
    expect(run('fundamental_dividend_trap', base({ ...signs, ...d })).state).toBe('match');
    expect(run('drips', base({ ...drip, ...d })).state).toBe('match');
  });
  // the field of the row wins, and no dividend at all is still none
  expect(run('drips', base({ ...drip, fields: { dividend_amount: 0 }, dividendAmount: 1 })).state).toBe('fail');
  expect(run('fundamental_dividend_trap', base({ ...signs, fields: {} })).state).toBe('fail');
});
