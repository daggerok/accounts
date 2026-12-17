/// <reference types="bun" />
// The named rules of the screener (plan composable-screener, step 3); every symbol and number is made up
import { beforeAll, expect, test } from 'bun:test';
import { loadRu } from './i18n';
import { RU } from './i18n/ru';
import { buildRegistry, defaultParams, namedRules, ruleLabel, treeNeeds, DIVIDEND_STREAK_YEARS_KEPT, namedRule } from './screen-predicates';
import { evaluateFilterTree, type FilterParams, type FilterRuleNode } from '../../shared/filter-tree';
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
  const rules = namedRules();
  expect(rules.map((r) => r.key)).toEqual(['drips', 'dividends_trap', 'k1_partnership', 'dividend_growth', 'uptrend_hh_hl', 'downtrend_lh_ll', 'steady_consolidation']);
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
