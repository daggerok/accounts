/// <reference types="bun" />
// The quality rules, presets and the page filter on made-up companies: N/A in its three modes on both sides of a !, AND, OR,
// the kill switches, the joined trees
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { MAX_TREE_DEPTH, evaluateFilterTree, heightOf, type FilterGroupNode, type FilterNode, type FilterParams } from '../../shared/filter-tree';
import { canJoin } from '../../shared/filter-combine';
import { QUALITY_CRITERIA, type QualityRaw } from '../../shared/quality';
import { QUALITY_KEYS, Q_SCORE, isQualityKey, qualityColumn, qualityTone } from './quality-columns';
import { universeRows, withQuality, type QualityState } from './quality-feed';
import { DEFAULT_QUALITY_VIEW, asQualityView, qualityFound, qualityPageKeys, qualityTree, togglePick } from './quality-page';
import { QUALITY_PRESETS, QUALITY_SCREENS, presetHint, ruleHint } from './quality-presets';
import { isQualityRule, keepNaTree, qualityRules } from './quality-rules';
import { NO_FCF_PAYOUT, scoreWhy } from './quality-texts';
import { buildRegistry, columnRule, namedRule, ruleLabel, treeNeeds } from './screen-predicates';
import { ALIAS_MAX, comboDef } from './screens';

const GOOD: QualityRaw = {
  name: 'Demo Foods Inc.', sector: 'Consumer Defensive', industry: 'Packaged Foods', businessType: 'regular', dividendYield: 2, fcfMargin: 18, fcfToNi: 1, revenueGrowth5y: 5, revenueWorstYear5y: -1,
  grossMargin: 50, grossMarginDrop5y: 1, operatingMargin: 20, roic: 20, netDebtToEbitda: 1, debtToEquity: 0.5, interestCoverage: 10, dividendsSum: 20, dividendsJudged: 10,
  fcfNegativeYears5y: 0, fcfPayout: 40, sharesChange1y: -1, sharesChange5y: -5, dividendCut5y: false,
};
const state: QualityState = { loadedAt: 1, rows: {
  GOOD1: GOOD,
  NOPAY: { ...GOOD, name: 'Demo Labs Inc.', sector: 'Technology', industry: 'Software', dividendYield: 0, fcfPayout: null, dividendsSum: null },
  NOROIC: { ...GOOD, name: 'Demo Gap Inc.', roic: null },
  DEBT: { ...GOOD, name: 'Demo Debt Inc.', netDebtToEbitda: 5 },
  PAYOUT: { ...GOOD, name: 'Demo Payout Inc.', fcfPayout: 90 },
  PART: { ...GOOD, name: 'Demo Partners LP' },
  FLY: { ...GOOD, name: 'Demo Air Inc.', sector: 'Industrials', industry: 'Airlines' },
  SHELL: { name: 'Demo Shell', sector: 'Financial Services', industry: 'Shell Companies' },
} };
const rows = universeRows(state);
const registry = buildRegistry({ typed: [], types: {}, label: (k) => k });
const passed = (tree: FilterGroupNode, ps: Position[] = rows): string[] => ps.filter((p) => evaluateFilterTree(tree, p, registry).matched).map((p) => p.symbol).sort();
const and = (...children: FilterNode[]): FilterGroupNode => ({ id: 'n0', kind: 'group', combinator: 'AND', children });
const screen = (id: string) => QUALITY_SCREENS.find((s) => s.id === id)!;
const roic = (negated = false, params?: FilterParams) => and(namedRule('n1', 'quality_roic', negated, params));

test('a company with no number at all is not a row', () => {
  expect(rows.map((p) => p.symbol)).toEqual(['GOOD1', 'NOPAY', 'NOROIC', 'DEBT', 'PAYOUT', 'PART', 'FLY']);
});

test('no data: not listed on either side of a ! by default, a yes or a no when the rule says so', () => {
  const all = rows.map((p) => p.symbol).sort();
  const known = all.filter((s) => s !== 'NOROIC');
  expect(passed(roic())).toEqual(known);
  expect(passed(roic(true))).toEqual([]);
  expect(passed(roic(false, { na: 'yes' }))).toEqual(all);
  expect(passed(roic(false, { na: 'no' }))).toEqual(known);
  expect(passed(roic(true, { na: 'yes' }))).toEqual([]);
  expect(passed(roic(true, { na: 'no' }))).toEqual(['NOROIC']);
});

test('keepNaTree lets the unknown rows through on both sides of a !, also under a turned group', () => {
  expect(passed(keepNaTree(roic(), true))).toContain('NOROIC');
  expect(passed(keepNaTree(roic(true), true))).toEqual(['NOROIC']);
  const turned = and({ id: 'n1', kind: 'group', combinator: 'OR', negated: true, children: [namedRule('n2', 'quality_roic', true)] });
  expect(passed(turned)).not.toContain('NOROIC');
  expect(passed(keepNaTree(turned, true))).toContain('NOROIC');
  expect(keepNaTree(turned, false)).toBe(turned);
  expect(keepNaTree(and(columnRule('n1', 'sector', 'x')), true).children[0]).toEqual(columnRule('n1', 'sector', 'x'));
});

test('Quality Core: all six checks, no risky sector, no K-1; a gap leaves the row out', () => {
  expect(passed(screen('q-core').def.tree)).toEqual(['GOOD1', 'NOPAY', 'PAYOUT']);
  expect(passed(keepNaTree(screen('q-core').def.tree, true))).toEqual(['GOOD1', 'NOPAY', 'NOROIC', 'PAYOUT']);
});

test('Quality + Safe Dividends asks for a payer with a safe payout', () => {
  expect(passed(screen('q-safe').def.tree)).toEqual(['GOOD1']);
  expect(passed(screen('q-dividends').def.tree)).toEqual(['GOOD1', 'PAYOUT']);
  expect(passed(screen('q-long').def.tree)).toEqual(['GOOD1', 'PAYOUT']);
});

test('Hide Bad keeps what is not proven bad, funds included; Candidates to sell is the other side without the unknown', () => {
  const fund: Position = { account: '1', kind: 'position', symbol: 'FUNDX', description: 'Demo Fund', securityType: 'Exchange Traded', fields: {} };
  const unread: Position = { account: '1', kind: 'position', symbol: 'UNREAD', description: 'Demo Unread Inc.', securityType: 'Equity', fields: {} };
  const held = rows.concat(fund, unread);
  expect(passed(screen('q-hide').def.tree, held)).toEqual(['FLY', 'FUNDX', 'GOOD1', 'NOPAY', 'NOROIC', 'UNREAD']);
  expect(passed(screen('q-sell').def.tree, held)).toEqual(['DEBT', 'PART', 'PAYOUT']);
});

test('the switches of the form and of the sectors', () => {
  const reit = universeRows({ loadedAt: 1, rows: { REIT1: { ...GOOD, name: 'Demo Realty Trust', businessType: 'reit' }, GOLD1: { ...GOOD, industry: 'Gold' } } });
  const form = (p?: FilterParams) => passed(and(namedRule('n1', 'quality_form_1099', false, p)), reit);
  expect(form()).toEqual(['GOLD1', 'REIT1']);
  expect(form({ noReit: true })).toEqual(['GOLD1']);
  expect(form({ noTrust: true })).toEqual(['GOLD1']);
  const risky = (p?: FilterParams) => passed(and(namedRule('n1', 'quality_excluded_sectors', false, p)), reit);
  expect(risky()).toEqual(['GOLD1']);
  expect(risky({ metals: false })).toEqual([]);
  expect(passed(and(namedRule('n1', 'quality_clear_sectors')))).toEqual(['DEBT', 'FLY', 'GOOD1', 'NOROIC', 'PART', 'PAYOUT']);
  expect(passed(and(namedRule('n1', 'quality_clear_sectors', false, { staples: false })))).toEqual(['FLY']);
});

test('AND and OR of two screens; every screen can be joined with another', () => {
  const pick = (op: 'AND' | 'OR') => passed(comboDef(op, [screen('q-sell'), screen('q-fcf-payout')], {}).tree);
  expect(pick('AND')).toEqual(['DEBT', 'PART']);
  expect(pick('OR')).toEqual(rows.map((p) => p.symbol).sort());
  QUALITY_SCREENS.forEach((s) => { expect([s.id, canJoin(s.def.tree)]).toEqual([s.id, true]); expect(heightOf(s.def.tree)).toBeLessThan(MAX_TREE_DEPTH); });
});

test('every screen is made of known rules and columns, has a hint, a short tab text and its own id', () => {
  expect(new Set(QUALITY_SCREENS.map((s) => s.id)).size).toBe(QUALITY_SCREENS.length);
  QUALITY_SCREENS.forEach((s) => {
    s.def.tree.children.forEach((c) => { expect(c.kind === 'rule' && !!registry[c.predicateKey]).toBe(true); });
    s.def.show.concat(s.def.sort ? s.def.sort.key : []).forEach((k) => expect(QUALITY_KEYS).toContain(k));
    expect((presetHint(s.id) || ruleHint(s.id)).length).toBeGreaterThan(10);
    expect(s.alias!.length).toBeLessThanOrEqual(ALIAS_MAX);
  });
  expect(QUALITY_PRESETS.length).toBe(6);
  expect(treeNeeds(screen('q-core').def.tree)).toEqual(['quality', 'criteria']);
});

test('a rule per criterion, each says its number in the formula and starts with its border', () => {
  const rules = qualityRules();
  expect(new Set(rules.map((r) => r.key)).size).toBe(rules.length);
  expect(rules.every((r) => isQualityRule(r.key) && r.params.some((p) => p.key === 'na'))).toBe(true);
  QUALITY_CRITERIA.forEach((c) => { if (c.border !== null) expect(rules.find((r) => r.key === `quality_${c.rule}`)!.params.find((p) => p.key === 'border')!.default).toBe(c.border); });
  const label = (key: string, params?: FilterParams) => ruleLabel(namedRule('n1', key, false, params), (k) => k);
  expect(label('quality_roic')).toBe('ROIC >= 12%');
  expect(label('quality_roic', { border: 15 })).toBe('ROIC >= 15%');
  expect(label('quality_kill_debt')).toBe('Net debt / EBITDA >= 3x');
  expect(label('quality_share_count_change', { years: '1Y' })).toBe('Share count change 1Y <= 0%');
});

test('the columns: text, value and tone; a payer without cash sorts above every payout; no data is empty', () => {
  const at = (s: string) => rows.find((p) => p.symbol === s)!;
  expect(QUALITY_KEYS.every(isQualityKey)).toBe(true);
  expect(qualityColumn(Q_SCORE).value!(at('GOOD1'))).toBe(3);
  expect(qualityColumn(Q_SCORE).text(at('DEBT'))).toBe('-1');
  expect(qualityColumn('q:roic').text(at('GOOD1'))).toBe('20%');
  expect(qualityColumn('q:roic').text(at('NOROIC'))).toBe('');
  expect(qualityColumn('q:form').text(at('PART'))).toBe('K-1');
  const noCash = universeRows({ loadedAt: 1, rows: { CASH0: { ...GOOD, fcfMargin: -3, fcfPayout: null } } })[0]!;
  expect(qualityColumn('q:fcfPayoutRatio').value!(noCash)).toBe(NO_FCF_PAYOUT);
  expect(qualityColumn('q:fcfPayoutRatio').text(noCash)).toBe('no FCF');
  expect([qualityTone('roic', at('GOOD1').quality!), qualityTone('netDebtToEbitda', at('DEBT').quality!), qualityTone('roic', at('NOROIC').quality!)]).toEqual(['strong', 'bad', '']);
  expect(scoreWhy(at('DEBT').quality!)).toBe('Kill switches: Net debt / EBITDA 5x');
  expect(scoreWhy(at('NOROIC').quality!)).toBe('5 of 6 core checks pass. ROIC: no data');
});

test('withQuality puts the facts on held stocks only, a share class by its other spelling', () => {
  const p = (symbol: string, securityType: string): Position => ({ account: '1', kind: 'position', symbol, description: '', securityType, fields: {} });
  const held = [p('GOOD1', 'Equity'), p('GOOD1', 'Exchange Traded'), p('DEMOB', 'Equity'), p('NONE1', 'Equity')];
  const out = withQuality(held, { loadedAt: 1, rows: { GOOD1: GOOD, 'DEMO-B': GOOD } });
  expect(out.map((x) => x.quality?.symbol)).toEqual(['GOOD1', undefined, 'DEMO-B', undefined]);
  expect(withQuality(held, null)).toBe(held);
  expect(withQuality(held, { loadedAt: 1, rows: {} })).toBe(held);
});

test('the page: the clear sectors switch, the picks and the kept N/A in one filter, the best score first', () => {
  const found = (v: Partial<typeof DEFAULT_QUALITY_VIEW>) => qualityFound(rows, qualityTree({ ...DEFAULT_QUALITY_VIEW, ...v }), registry).map((p) => p.symbol);
  expect(found({})).toEqual(['GOOD1', 'PAYOUT']);
  expect(found({ clear: false })).toEqual(['GOOD1', 'NOPAY', 'PAYOUT']);
  expect(found({ keepNa: true })).toEqual(['GOOD1', 'NOROIC', 'PAYOUT']);
  expect(found({ picks: [], clear: false })).toHaveLength(rows.length);
  expect(qualityTree({ ...DEFAULT_QUALITY_VIEW, picks: [], clear: false })).toBeNull();
  expect(found({ picks: ['q-sell', 'q-roic'], op: 'OR', clear: false })).toHaveLength(6);
  expect(qualityPageKeys(DEFAULT_QUALITY_VIEW)[0]).toBe(Q_SCORE);
  expect(new Set(qualityPageKeys({ ...DEFAULT_QUALITY_VIEW, picks: ['q-core', 'q-dividends'] })).size).toBe(9);
});

test('the saved view: a broken one is the default, unknown screens go; a second pick joins with AND', () => {
  expect(asQualityView(undefined)).toEqual(DEFAULT_QUALITY_VIEW);
  expect(asQualityView({ picks: ['q-safe', 'nope', 'q-safe', 5], op: 'XOR', clear: false, keepNa: true })).toEqual({ picks: ['q-safe'], op: 'AND', clear: false, keepNa: true, guide: false });
  const two = togglePick({ ...DEFAULT_QUALITY_VIEW, op: 'OR' }, 'q-roic');
  expect(two).toMatchObject({ picks: ['q-core', 'q-roic'], op: 'AND' });
  expect(togglePick({ ...two, op: 'OR' }, 'q-core')).toMatchObject({ picks: ['q-roic'], op: 'OR' });
});

test('in Russian every rule, param, screen and hint has its words', async () => {
  const { lang, loadRu, t } = await import('./i18n');
  await loadRu();
  lang.set('ru');
  try {
    const cyrillic = (text: string) => expect([text, /[а-яё]/i.test(text)]).toEqual([text, true]);
    qualityRules().forEach((r) => { cyrillic(r.hint); r.params.forEach((p) => { cyrillic(p.label); cyrillic(p.hint); }); });
    QUALITY_SCREENS.forEach((s) => { cyrillic(presetHint(s.id) || ruleHint(s.id)); expect(Array.from(t(s.alias!)).length).toBeLessThanOrEqual(ALIAS_MAX); });
  } finally { lang.set('en'); }
});
