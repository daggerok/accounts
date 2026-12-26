/// <reference types="bun" />
// The screens of the 🔍 panel (owner 2026-12-14): the DRIPs screen, and the edit rules: a change by hand is a draft that
// differs from the saved values, Save as makes an own screen, Reset drops the draft
import { expect, test } from 'bun:test';
import { RU } from './i18n/ru';
const SORT = { key: 'marketCap', dir: -1 } as const; // the sort Positions has when the screen sets none
import { QUALITY_SCREENS } from './quality-presets';
import { screenGroups, canClearPick, chipNote, pickState, addShown, allScreens, appliedScreens, comboDef, pickAlias, NO_TRAP_DEF, TRAP_DEF, asDef, clearedView, takeBefore, appliedScreen, asDrafts, asOwn, cleanName, defOf, DRIPS_DEF, K1_DEF, dropShown, liveTree, newOwnId, READY_SCREENS, sameDef, screenApplied, splitTree, tabAlias, type Screen, type ScreenDef, ALIAS_MAX, treeOfFilters, viewOf, withDraft } from './screens';
import { buildRegistry, columnRule, treeNeeds } from './screen-predicates';
import { countTree } from './screen-universe';
import { positionColumn } from './position-columns';
import { columnTypes, rowTest } from '../../shared/typed-columns';
import { addRule, evaluateFilterTree, newNodeId, parseTree, removeNode, sameTree, serializeTree, type FilterGroupNode } from '../../shared/filter-tree';
import { loadPrefs } from './prefs';
import type { Position } from '../../shared/model';

// a column rule added to the root, as the builder's + Rule does
const withRule = (def: ScreenDef, key: string, expr: string): ScreenDef => ({ ...def, tree: addRule(def.tree, def.tree.id, columnRule(newNodeId(def.tree), key, expr)) });

const drips = READY_SCREENS().find((s) => s.id === 'drips')!;

test('the DRIPs screen filters, sorts and shows the DRIP columns, other hidden columns stay hidden', () => {
  const v = viewOf(DRIPS_DEF, ['dripAdj', 'dripAdjUsd', 'drip', 'dripUsd', 'dividendAmount', 'beta', 'dripMin'], SORT);
  expect(v.tab).toBe('positions');
  expect(v.filters).toEqual({ dividendAmount: '>0', dripAdjUsd: '>0' });
  expect(v.sort).toEqual({ key: 'dripAdjUsd', dir: 1 });
  // only the adjusted DRIP $ and DRIP come on (owner 2026-12-14); Non-adj. and Dividend stay as they were
  expect(v.hidden).toEqual(['drip', 'dripUsd', 'dividendAmount', 'beta', 'dripMin']);
  expect(v.search).toBe('');
});

test('a view on an empty hidden list keeps it empty and an empty filter row filters nothing', () => {
  expect(viewOf(DRIPS_DEF, [], SORT).hidden).toEqual([]);
  expect(viewOf(withRule(DRIPS_DEF, 'beta', '  '), [], SORT).filters).toEqual({ dividendAmount: '>0', dripAdjUsd: '>0' });
  expect(splitTree(treeOfFilters({ a: '', b: '>1' })).filters).toEqual({ b: '>1' });
});

test('a screen counts as applied until a filter, the sort or its columns change by hand', () => {
  const now = { ...viewOf(DRIPS_DEF, [], SORT), hidden: ['beta'] };
  expect(screenApplied(DRIPS_DEF, now)).toBe(true);
  expect(screenApplied(DRIPS_DEF, { ...now, filters: { dividendAmount: '>0' } })).toBe(false);
  expect(screenApplied(DRIPS_DEF, { ...now, sort: { key: 'dripAdjUsd', dir: -1 } })).toBe(false);
  expect(screenApplied(DRIPS_DEF, { ...now, hidden: ['dripAdjUsd'] })).toBe(false);
  expect(screenApplied(DRIPS_DEF, { ...now, tab: 'summary' })).toBe(false);
});

test('an edited definition differs from the saved one; changed back it is the same again, whatever the column order', () => {
  const edited = withRule(DRIPS_DEF, 'beta', '>1');
  expect(sameDef(edited, DRIPS_DEF)).toBe(false);
  expect(sameDef({ ...edited, tree: removeNode(edited.tree, 'n4') }, DRIPS_DEF)).toBe(true);
  expect(sameDef(withRule(DRIPS_DEF, 'beta', ''), DRIPS_DEF)).toBe(true); // an empty row is no change
  expect(sameDef({ ...DRIPS_DEF, sort: { key: 'dripAdjUsd', dir: -1 } }, DRIPS_DEF)).toBe(false);
  expect(sameDef({ ...DRIPS_DEF, show: DRIPS_DEF.show.slice().reverse() }, DRIPS_DEF)).toBe(true);
  expect(sameDef(addShown(DRIPS_DEF, 'beta'), DRIPS_DEF)).toBe(false);
  expect(sameDef(dropShown(addShown(DRIPS_DEF, 'beta'), 'beta'), DRIPS_DEF)).toBe(true);
  expect(addShown(DRIPS_DEF, 'dripAdj')).toBe(DRIPS_DEF);
});

test('a draft is kept only while it differs; the list shows the draft of a screen, the saved values of another', () => {
  const edited = withRule(DRIPS_DEF, 'beta', '>1');
  const drafts = withDraft({}, drips, edited);
  expect(Object.keys(drafts)).toEqual(['drips']);
  expect(defOf(drips, drafts)).toBe(edited);
  expect(defOf({ ...drips, id: 'own-1' }, drafts)).toBe(DRIPS_DEF);
  expect(withDraft(drafts, drips, DRIPS_DEF)).toEqual({});
});

test('Save as: an own screen gets the next free id, never one of a deleted screen in use, and a clean name', () => {
  expect(newOwnId([])).toBe('own-1');
  const own = [{ id: 'own-1', name: 'A', def: DRIPS_DEF }, { id: 'own-3', name: 'B', def: DRIPS_DEF }];
  expect(newOwnId(own)).toBe('own-4');
  expect(allScreens(own).slice(0, 6).concat(allScreens(own).slice(-2)).map((s) => [s.id, s.own])).toEqual([['drips', false], ['trap', false], ['no-trap', false], ['k1', false], ['quality', false], ['steady', false], ['own-1', true], ['own-3', true]]);
  expect(cleanName('  Mine  ')).toBe('Mine');
  expect(cleanName('x'.repeat(60))).toHaveLength(40);
  expect(cleanName('   ')).toBe('');
});

test('saved screens and drafts from the browser are cleaned: bad shapes are dropped', () => {
  expect(asDrafts({ drips: DRIPS_DEF, bad: { filters: 1 }, worse: null })).toEqual({ drips: DRIPS_DEF });
  expect(asDrafts([1])).toEqual({});
  const ok = { id: 'own-2', name: ' Mine ', def: { filters: { beta: '>1', x: 5 }, sort: { key: 'beta', dir: -1 }, show: ['beta', 7] } };
  expect(asOwn([ok, ok, { ...ok, id: 'x' }, { ...ok, id: 'own-5', name: '' }, { ...ok, id: 'own-6', def: { sort: {} } }]))
    .toEqual([{ id: 'own-2', name: 'Mine', def: { tree: treeOfFilters({ beta: '>1' }), sort: { key: 'beta', dir: -1 }, show: ['beta'] } }]);
  expect(asOwn('nope')).toEqual([]);
});

test('the Positions tab takes the name of the applied screen: the ready one, an own one by its saved or edited values, else none', () => {
  const view = viewOf(DRIPS_DEF, [], SORT);
  expect(appliedScreen([], {}, view)?.name).toBe('DRIPs');
  expect(appliedScreen([], {}, { ...view, search: 'x' })).toBeNull();
  expect(appliedScreen([], {}, { ...view, tab: 'summary' })).toBeNull();
  const own = [{ id: 'own-1', name: 'Big DRIPs', def: { ...DRIPS_DEF, tree: treeOfFilters({ dripAdjUsd: '>5' }) } }];
  expect(appliedScreen(own, {}, viewOf(own[0]!.def, [], SORT))?.name).toBe('Big DRIPs');
  // an edit kept as a draft is what Apply puts on Positions, so that is the one named
  const drafts = { drips: { ...DRIPS_DEF, tree: treeOfFilters({ dripAdjUsd: '>9' }) } };
  expect(appliedScreen([], drafts, viewOf(drafts.drips, [], SORT))?.name).toBe('DRIPs');
  expect(appliedScreen([], drafts, view)).toBeNull();
  // Clear Filters empties the filters: no screen is applied, the tab says Positions again
  expect(appliedScreen([], {}, { ...view, filters: {}, screenTree: null })).toBeNull();
});

test('the tab text of a screen is short in both languages: a ready alias, an own name cut with an ellipsis', () => {
  const ru = (text: string): string => RU[text] ?? text;
  READY_SCREENS().forEach((s) => {
    expect(Array.from(tabAlias(s, (x) => x)).length).toBeLessThanOrEqual(ALIAS_MAX);
    expect(Array.from(tabAlias(s, ru)).length).toBeLessThanOrEqual(ALIAS_MAX);
  });
  const own = (name: string) => ({ id: 'own-1', name, own: true, def: DRIPS_DEF });
  expect(tabAlias(own('Big'), ru)).toBe('Big');
  expect(tabAlias(own('Eight888'), ru)).toBe('Eight888');
  expect(tabAlias(own('Big dividend payers'), ru)).toBe('Big div…');
  expect(Array.from(tabAlias(own('Очень длинное имя'), ru)).length).toBe(ALIAS_MAX);
});

const std = { hidden: ['dripAdjUsd', 'dripAdj', 'beta'], sort: { key: 'marketCap', dir: -1 as const } };

test('Clear Filters after a screen hides again only the columns the screen turned on and gives back the sort; a column hidden by hand stays hidden', () => {
  // SEC yield was hidden by the owner before; the DRIP columns were hidden too
  const hidden = ['dripAdjUsd', 'dripAdj', 'secYield'];
  const applied = { ...viewOf(DRIPS_DEF, hidden, SORT), screensOwn: [], screenDrafts: {}, screenBefore: takeBefore(DRIPS_DEF, { hidden, sort: std.sort }, null) };
  expect(applied.hidden).toEqual(['secYield']);
  const out = clearedView(applied, std);
  expect(out.filters).toEqual({});
  expect(out.hidden?.slice().sort()).toEqual(['dripAdj', 'dripAdjUsd', 'secYield']);
  expect(out.sort).toEqual(std.sort);
  expect(out.screenBefore).toBeNull();
});

test('DRIP columns the owner already showed before the screen stay shown after Clear Filters', () => {
  const hidden = ['beta'];
  const applied = { ...viewOf(DRIPS_DEF, hidden, SORT), screensOwn: [], screenDrafts: {}, screenBefore: takeBefore(DRIPS_DEF, { hidden, sort: std.sort }, null) };
  expect(clearedView(applied, std).hidden).toEqual(['beta']);
});

test('a second screen applied over the first keeps the first record and its columns', () => {
  const first = takeBefore(DRIPS_DEF, { hidden: ['dripAdjUsd', 'dripAdj'], sort: std.sort }, null);
  const second = takeBefore({ ...DRIPS_DEF, show: ['dripAdj', 'beta'] }, { hidden: ['beta'], sort: { key: 'x', dir: 1 } }, first);
  expect(second.on).toEqual(['dripAdjUsd', 'dripAdj', 'beta']);
  expect(second.sort).toEqual(std.sort);
});

test('Clear Filters with a screen applied and no record kept hides the screen columns the standard view hides', () => {
  const applied = { ...viewOf(DRIPS_DEF, std.hidden, SORT), screensOwn: [], screenDrafts: {}, screenBefore: null };
  const out = clearedView(applied, std);
  expect(out.hidden?.slice().sort()).toEqual(['beta', 'dripAdj', 'dripAdjUsd']);
  expect(out.sort).toEqual(std.sort);
});

test('Clear Filters with no screen applied only clears the search and the filters', () => {
  const plain = { tab: 'positions' as const, search: '', filters: { symbol: 'a' }, sort: { key: 'symbol', dir: 1 as const }, hidden: ['beta'], screensOwn: [], screenDrafts: {}, screenBefore: null, screenTree: null };
  expect(clearedView(plain, std)).toEqual({ search: '', filters: {}, screenTree: null, screenPick: [], screenOp: 'AND' });
});

test('a screen with no sort leaves the sort of the page alone: applied, compared, cleared (owner 2026-12-15: remove sort order)', () => {
  const none = { ...DRIPS_DEF, sort: null };
  expect(viewOf(none, [], { key: 'beta', dir: 1 }).sort).toEqual({ key: 'beta', dir: 1 });
  expect(viewOf(DRIPS_DEF, [], { key: 'beta', dir: 1 }).sort).toEqual({ key: 'dripAdjUsd', dir: 1 });
  expect(sameDef(none, DRIPS_DEF)).toBe(false);
  expect(sameDef(none, { ...none })).toBe(true);
  expect(screenApplied(none, { ...viewOf(none, [], { key: 'beta', dir: -1 }) })).toBe(true);
  expect(asDef({ filters: {}, sort: null, show: [] })).toEqual({ tree: treeOfFilters({}), sort: null, show: [] });
  expect(asDef({ filters: {}, show: [] })).toBeNull();
});

test('the trap screens: Dividends Trap and No Dividends Trap are opposites on Dist. rate and Total %, K-1 in portfolio is the fourth', () => {
  expect(READY_SCREENS().slice(0, 6).map((s) => [s.id, s.alias])).toEqual([['drips', 'DRIPs'], ['trap', 'DivTrap'], ['no-trap', 'NoTrap'], ['k1', 'K-1'], ['quality', 'QualDiv'], ['steady', 'Steady']]);
  expect(splitTree(TRAP_DEF.tree).filters).toEqual({});
  expect(TRAP_DEF.tree.combinator).toBe('OR');
  expect(splitTree(TRAP_DEF.tree).rest!.children.map((c) => (c as { predicateKey: string }).predicateKey)).toEqual(['dividends_trap', 'fundamental_dividend_trap']);
  expect(TRAP_DEF.sort).toEqual({ key: 'totalGlPct', dir: 1 });
  expect(splitTree(NO_TRAP_DEF.tree).rest).not.toBeNull(); // a dividend AND NOT the trap AND NOT a K-1: a tree, not plain filters
  expect(splitTree(NO_TRAP_DEF.tree).filters).toEqual({ dividendAmount: '>0' });
  expect(NO_TRAP_DEF.sort).toEqual({ key: 'distRate', dir: -1 });
  expect(K1_DEF.sort).toEqual({ key: 'currentValue', dir: -1 });
  expect(K1_DEF.show).toEqual([]);
  for (const s of READY_SCREENS()) expect((s.alias ?? '').length).toBeLessThanOrEqual(ALIAS_MAX);
  expect(RU['Dividends Trap']).toBeTruthy();
  expect(RU['No Dividends Trap']).toBeTruthy();
});

test('the DRIPs screen splits into the two header filters and one negated k1_partnership; its need is the criteria feed', () => {
  const split = splitTree(DRIPS_DEF.tree);
  expect(split.filters).toEqual({ dividendAmount: '>0', dripAdjUsd: '>0' });
  expect(split.rest!.children.map((c) => [(c as { predicateKey: string }).predicateKey, c.negated])).toEqual([['k1_partnership', true]]);
  expect(treeNeeds(split.rest)).toEqual(['criteria']);
  expect(treeNeeds(TRAP_DEF.tree)).toEqual(['criteria', 'annual']);
  expect(treeNeeds(null)).toEqual([]);
});

// ---- screens as trees (plan composable-screener, step 1); every symbol and number is made up ----

/** no fundamental trap: dividend growth 5, payout 60, coverage 10, net debt flat over 3 years */
const SOUND = {
  buy: { source: 'stocks', fields: { dividendGrowth3y: 5, payoutForType: 60, interestCoverage: 10 }, flags: '', stops: '', tags: '', asOf: '', defs: [], stopDefs: [] },
  annual: { end: ['2025-12-31', '2024-12-31', '2023-12-31', '2022-12-31'], revenue: [1, 1, 1, 1], netIncome: [1, 1, 1, 1], fcf: [1, 1, 1, 1], debt: [150, 150, 150, 150], cash: [50, 50, 50, 50], equity: [100, 100, 100, 100], operatingIncome: [1, 1, 1, 1], taxRate: [0.2, 0.2, 0.2, 0.2], sharesDiluted: [] },
} as unknown as Partial<Position>;
const P = (symbol: string, dividendAmount: number, distRate: number, totalGlPct?: number): Position =>
  ({ account: 'T0000001', kind: 'position', symbol, description: `${symbol} DEMO`, quantity: 1, currentValue: 100, securityType: 'Equity', fields: { dividend_amount: dividendAmount }, distRate, totalGlPct, ...SOUND });
const ROWS = [P('A', 1, 9, -20), P('B', 1, 9, -5), P('C', 1, 3, -20), P('D', 1, 3, 5), P('E', 0, 9, -20), P('F', 1, 9)];
const typed = ['dividendAmount', 'distRate', 'totalGlPct'].map((k) => positionColumn(k));
const types = columnTypes(typed, ROWS, {}).types;
const registry = buildRegistry({ typed, types, label: (k) => k });
const matches = (tree: FilterGroupNode): string[] => ROWS.filter((p) => evaluateFilterTree(liveTree(tree), p, registry).matched).map((p) => p.symbol);
const missing = (tree: FilterGroupNode): string[] => ROWS.filter((p) => evaluateFilterTree(liveTree(tree), p, registry).state === 'missing').map((p) => p.symbol);

test('a screen saved before the trees (filters by column) becomes the same flat tree, in drafts and own screens too', () => {
  const old = asDef({ filters: { dividendAmount: '>0', dripAdjUsd: '>0' }, sort: { key: 'dripAdjUsd', dir: 1 }, show: ['dripAdjUsd', 'dripAdj'] })!;
  expect(old.tree).toEqual(treeOfFilters({ dividendAmount: '>0', dripAdjUsd: '>0' }));
  expect(sameDef(old, { ...DRIPS_DEF, tree: treeOfFilters({ dividendAmount: '>0', dripAdjUsd: '>0' }) })).toBe(true);
  const drafts = asDrafts({ drips: { filters: { beta: '>1' }, sort: null, show: [] } });
  expect(Object.keys(drafts)).toEqual(['drips']);
  expect(splitTree(drafts.drips!.tree).filters).toEqual({ beta: '>1' });
  const own = asOwn([{ id: 'own-1', name: 'A', def: { filters: { beta: '>1' }, sort: null, show: [] } }]);
  expect(own.length).toBe(1);
  expect(splitTree(own[0]!.def.tree).filters).toEqual({ beta: '>1' });
  // a tree it cannot read drops the screen
  expect(asDef({ tree: { version: 2 }, sort: null, show: [] })).toBeNull();
});

test('applying a screen: plain column rules on top go to the header filters, the rest to screenTree', () => {
  const drips = viewOf(DRIPS_DEF, [], SORT);
  expect(drips.filters).toEqual({ dividendAmount: '>0', dripAdjUsd: '>0' });
  expect(drips.screenTree!.children.map((c) => c.negated)).toEqual([true]); // the K-1 exclusion
  const noTrap = viewOf(NO_TRAP_DEF, [], SORT);
  expect(noTrap.filters).toEqual({ dividendAmount: '>0' });
  expect(noTrap.screenTree).not.toBeNull();
  expect(noTrap.screenTree!.combinator).toBe('AND');
  expect(noTrap.screenTree!.children.length).toBe(3);
  expect(noTrap.screenTree!.children.every((c) => c.kind === 'rule' && c.negated === true)).toBe(true);
  expect(screenApplied(NO_TRAP_DEF, noTrap)).toBe(true);
  expect(screenApplied(NO_TRAP_DEF, { ...noTrap, screenTree: null })).toBe(false);
  // Clear Filters takes both away
  const cleared = clearedView({ ...noTrap, screensOwn: [], screenDrafts: {}, screenBefore: null }, std);
  expect(cleared.screenTree).toBeNull();
  expect(cleared.filters).toEqual({});
});

test('No Dividends Trap is the exact negation of the trap among the payers; a missing Total % is neither, it is no data', () => {
  // the ready Dividends Trap has no dividend rule: E (no dividend) is a trap by its rate and loss
  expect(matches(TRAP_DEF.tree)).toEqual(['A', 'E']);
  // among the payers: the trap is A only, No Trap is B, C and D; E (no dividend) fails both; F (no Total %) is missing in both
  const payersTrap: FilterGroupNode = { id: 'n0', kind: 'group', combinator: 'AND', children: [columnRule('n1', 'dividendAmount', '>0'), columnRule('n2', 'distRate', '>8'), columnRule('n3', 'totalGlPct', '<-10')] };
  expect(matches(payersTrap)).toEqual(['A']);
  expect(matches(NO_TRAP_DEF.tree)).toEqual(['B', 'C', 'D']);
  expect(missing(payersTrap)).toEqual(['F']);
  expect(missing(NO_TRAP_DEF.tree)).toEqual(['F']);
  expect(missing(TRAP_DEF.tree)).toEqual(['F']);
  const count = countTree(NO_TRAP_DEF.tree, { rows: ROWS, typed, types }, (k) => k, 'all');
  expect(count).toEqual({ matched: 3, total: 6, noData: [{ symbol: 'F', missing: ['Total %'] }] });
});

test('split equals whole: the header filters AND the rest of the tree list exactly what the whole tree lists', () => {
  const or: FilterGroupNode = { id: 'n0', kind: 'group', combinator: 'OR', children: [columnRule('n1', 'dividendAmount', '>0'), columnRule('n2', 'distRate', '>8')] };
  [DRIPS_DEF.tree, NO_TRAP_DEF.tree, TRAP_DEF.tree, or].forEach((tree) => {
    const split = splitTree(tree);
    const header = rowTest(typed, types, split.filters);
    ROWS.forEach((p) => {
      const whole = evaluateFilterTree(liveTree(tree), p, registry).matched;
      const parts = (!header || header(p)) && (!split.rest || evaluateFilterTree(split.rest, p, registry).matched);
      expect(`${p.symbol}:${parts}`).toBe(`${p.symbol}:${whole}`);
    });
  });
});

test('a column rule with an empty or unreadable expression, or an unknown column, says nothing', () => {
  const t1: FilterGroupNode = { id: 'n0', kind: 'group', combinator: 'AND', children: [columnRule('n1', 'distRate', '  '), columnRule('n2', 'nope', '>1'), columnRule('n3', 'distRate', '>>>')] };
  expect(matches(t1)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
});

test('the screener keeps no kind: Clear Filters never returns the Funds and Stocks of the Positions head card', () => {
  const applied = { ...viewOf(DRIPS_DEF, [], SORT), screensOwn: [], screenDrafts: {}, screenBefore: null };
  const out = clearedView(applied, std);
  expect('positionsOf' in out).toBe(false);
  expect('screenKind' in out).toBe(false);
});

// ---- No Dividends Trap and funds (plan composable-screener, step 4); every name and number is made up ----

test('No Dividends Trap keeps funds (a fund is not a fundamental trap); removing its fundamental trap rule changes only the trap row, kept as a draft', () => {
  const row = (symbol: string, over: Record<string, unknown>): Position => ({ account: 'T0000001', kind: 'position', symbol, description: `${symbol} DEMO`, quantity: 1, currentValue: 100, securityType: 'Equity', fields: { dividend_amount: 1 }, distRate: 3, totalGlPct: 5, ...over } as unknown as Position);
  const crit = (f: Record<string, number | string>) => ({ source: 'stocks', fields: f, flags: '', stops: '', tags: '', asOf: '', defs: [], stopDefs: [] });
  const flat = { end: ['2025-12-31', '2024-12-31', '2023-12-31', '2022-12-31'], revenue: [1, 1, 1, 1], netIncome: [1, 1, 1, 1], fcf: [1, 1, 1, 1], debt: [150, 150, 150, 150], cash: [50, 50, 50, 50], equity: [100, 100, 100, 100], operatingIncome: [1, 1, 1, 1], taxRate: [0.2, 0.2, 0.2, 0.2], sharesDiluted: [] };
  const OK = row('OK', { buy: crit({ name: 'Demo Corp', dividendGrowth3y: 5, payoutForType: 60, interestCoverage: 10 }), annual: flat });
  const FT = row('FT', { buy: crit({ name: 'Demo Corp', dividendGrowth3y: -2, payoutForType: 120, interestCoverage: 10 }), annual: flat });
  const FD = row('FD', { securityType: 'Exchange Traded', description: 'Demo Fund', buy: crit({ name: 'Demo Fund' }) });
  const rows = [OK, FT, FD];
  const u = { rows, typed, types: columnTypes(typed, rows, {}).types };
  const reg = buildRegistry({ typed, types: u.types, label: (k) => k });
  const states = (tree: FilterGroupNode) => rows.map((p) => `${p.symbol}:${evaluateFilterTree(liveTree(tree), p, reg).state}`);
  const ready = NO_TRAP_DEF.tree;
  expect(states(ready)).toEqual(['OK:match', 'FT:fail', 'FD:match']);
  expect(countTree(ready, u, (k) => k, 'all')).toEqual({ matched: 2, total: 3, noData: [] });
  // the owner removes the fundamental trap rule: the fundamental trap FT is listed too
  const noN3 = removeNode(ready, 'n3');
  expect(states(noN3)).toEqual(['OK:match', 'FT:match', 'FD:match']);
  expect(countTree(noN3, u, (k) => k, 'all')).toEqual({ matched: 3, total: 3, noData: [] });
  // n2 (the Dividends Trap) or n4 (K-1) removed: no change for these rows
  expect(countTree(removeNode(ready, 'n2'), u, (k) => k, 'all')).toEqual({ matched: 2, total: 3, noData: [] });
  expect(countTree(removeNode(ready, 'n4'), u, (k) => k, 'all')).toEqual({ matched: 2, total: 3, noData: [] });
  ['n1', 'n2', 'n3', 'n4'].forEach((id) => {
    const t = removeNode(ready, id);
    expect(sameTree(parseTree(serializeTree(t)), t)).toBe(true);
  });
  // the edit is kept as a draft of the ready screen, read back after a reload, and is what the list shows
  const noTrap = READY_SCREENS().find((x) => x.id === 'no-trap')!;
  const def = { ...NO_TRAP_DEF, tree: noN3 };
  const drafts = withDraft({}, noTrap, def);
  const loaded = loadPrefs({ getItem: () => JSON.stringify({ screenDrafts: drafts }) });
  expect(sameDef(defOf(noTrap, loaded.screenDrafts), def)).toBe(true);
  expect(sameDef(defOf(noTrap, loaded.screenDrafts), NO_TRAP_DEF)).toBe(false);
});

test('the step 4 screens: Quality Dividend Compounders and Steady Base & FCF Growth, their needs and Russian lines', () => {
  const byId = (id: string) => READY_SCREENS().find((x) => x.id === id)!;
  const keys = (tree: FilterGroupNode) => tree.children.map((c) => (c.kind === 'rule' ? `${c.negated ? '!' : ''}${c.predicateKey}` : 'group'));
  expect(keys(byId('quality').def.tree)).toEqual(['column', '!k1_partnership', '!dividends_trap', 'dividend_growth', 'stable_fcf']);
  expect(byId('quality').def.sort).toEqual({ key: 'distRate', dir: -1 });
  expect(byId('quality').def.show).toEqual(['distRate']);
  expect(keys(byId('steady').def.tree)).toEqual(['!k1_partnership', 'steady_consolidation', 'fcf_growth']);
  expect(byId('steady').def.sort).toBeNull();
  expect(treeNeeds(byId('steady').def.tree)).toEqual(['criteria', 'candles', 'annual']);
  expect(treeNeeds(NO_TRAP_DEF.tree)).toEqual(['criteria', 'annual']);
  ['Quality Dividend Compounders', 'QualDiv', 'Steady Base & FCF Growth', 'Steady'].forEach((k) => expect(RU[k]).toBeTruthy());
  expect(RU['QualDiv']).toBe('КачДив');
  expect(RU['Steady']).toBe('База');
});

// several screens in one run (owner 2026-12-16)
const byId = (...ids: string[]) => ids.map((id) => READY_SCREENS().find((s) => s.id === id)!);

test('comboDef: the first sort, the columns of all in order without repeats, one screen is itself', () => {
  const [drips, trap, k1] = byId('drips', 'trap', 'k1') as [Screen, Screen, Screen];
  expect(comboDef('AND', [drips], {})).toBe(DRIPS_DEF);
  const two = comboDef('OR', [trap, drips], {});
  expect(two.sort).toEqual(TRAP_DEF.sort);
  expect(two.show).toEqual(['distRate', 'totalGlPct', 'dripAdjUsd', 'dripAdj']);
  expect(two.tree.combinator).toBe('OR');
  expect(two.tree.children.length).toBe(2);
  expect(comboDef('AND', [k1, drips], {}).sort).toEqual(K1_DEF.sort);
  // the edit of a screen is what runs
  const draft = { ...K1_DEF, sort: null };
  expect(comboDef('AND', [drips, k1], { k1: draft }).sort).toEqual(DRIPS_DEF.sort);
});

test('appliedScreens: two selected screens are shown together only while Positions shows their combination; one screen as before; the tab text joins aliases', () => {
  const ru = (x: string): string => RU[x] ?? x;
  const picked = byId('drips', 'k1');
  const def = comboDef('AND', picked, {});
  const view = viewOf(def, [], SORT);
  const both = appliedScreens([], {}, view, null, ['drips', 'k1'], 'AND');
  expect(both?.screens.map((s) => s.id)).toEqual(['drips', 'k1']);
  expect(pickAlias(both!.screens, 'AND', ru)).toBe('DRIPs + K-1');
  expect(pickAlias(both!.screens, 'OR', ru)).toBe('DRIPs | K-1');
  // the other operator is another view
  expect(appliedScreens([], {}, view, null, ['drips', 'k1'], 'OR')).toBeNull();
  // one screen: the pick is ignored, the view decides
  const one = appliedScreens([], {}, viewOf(DRIPS_DEF, [], SORT), null, ['drips'], 'AND');
  expect(one?.screens.map((s) => s.id)).toEqual(['drips']);
  expect(one?.def).toBe(DRIPS_DEF);
  expect(appliedScreens([], {}, { ...view, search: 'x' }, null, ['drips', 'k1'], 'AND')).toBeNull();
});

test('Clear Filters after a combination turns its columns off again and clears the selection', () => {
  const picked = byId('drips', 'trap');
  const def = comboDef('OR', picked, {});
  const hidden = ['dripAdjUsd', 'dripAdj', 'distRate', 'totalGlPct'];
  const applied = { ...viewOf(def, hidden, SORT), screensOwn: [], screenDrafts: {}, screenPick: ['drips', 'trap'], screenOp: 'OR' as const, screenBefore: takeBefore(def, { hidden, sort: std.sort }, null) };
  expect(applied.hidden).toEqual([]);
  const out = clearedView(applied, std);
  expect(out.screenPick).toEqual([]);
  expect(out.screenTree).toBeNull();
  expect(out.hidden?.slice().sort()).toEqual(hidden.slice().sort());
  expect(out.sort).toEqual(std.sort);
});

test('the ↺ button: off with nothing selected, on with one or several', () => {
  const all = READY_SCREENS();
  expect(canClearPick([])).toBe(false);
  expect(canClearPick(all.slice(0, 1))).toBe(true);
  expect(canClearPick(all.slice(0, 3))).toBe(true);
});

// the atoms: one ready screen per criterion (Hamlin 7, Bahnsen 12), made-up rows AAA, BBB, CCC
const ATOM_IDS = ['h-yield', 'h-growth', 'h-chowder', 'h-fcf', 'h-debt', 'h-roe', 'h-cap', 'b-yield', 'b-streak', 'b-growth', 'b-payout', 'b-leverage', 'b-coverage', 'b-roic', 'b-pe', 'b-buyback', 'b-shyield', 'b-beta', 'b-1099'];
const atomOf = (id: string) => READY_SCREENS().find((s) => s.id === id)!;
const crit = (fields: Record<string, number>) => ({ buy: { source: 'stocks', fields, flags: '', stops: '', tags: '', asOf: '', defs: [], stopDefs: [] } });
const AAA = { ...P('AAA', 1, 3), ...crit({ dividendStreak: 6, dividendGrowth5y: 5, payoutRatio: 50, netDebtToEbitda: 1, interestCoverage: 9, forwardPe: 15 }), beta: 0.6 } as unknown as Position;
const BBB = { ...P('BBB', 1, 1), ...crit({ dividendStreak: 2, dividendGrowth5y: 2, payoutRatio: 90, netDebtToEbitda: 5, interestCoverage: 2, forwardPe: 30 }), beta: 1.3 } as unknown as Position;
const CCC = { ...P('CCC', 1, 3), ...crit({ dividendStreak: 8, dividendGrowth5y: 6, payoutRatio: 40, netDebtToEbitda: 2 }), description: 'CCC PARTNERS LP' } as unknown as Position;
const atomHits = (id: string): string[] => [AAA, BBB, CCC].filter((p) => evaluateFilterTree(liveTree(atomOf(id).def.tree), p, registry).matched).map((p) => p.symbol);

test('19 atoms: 7 of Hamlin then 12 of Bahnsen, each an AND group with one rule, no sort, no columns, alias within the limit', () => {
  const atoms = READY_SCREENS().filter((s) => s.group === 'hamlin' || s.group === 'bahnsen');
  expect(atoms.map((s) => s.id)).toEqual(ATOM_IDS);
  expect(atoms.filter((s) => s.group === 'hamlin')).toHaveLength(7);
  expect(atoms.filter((s) => s.group === 'bahnsen')).toHaveLength(12);
  atoms.forEach((s) => {
    expect(s.def.tree.combinator).toBe('AND');
    expect(s.def.tree.children).toHaveLength(1);
    expect(s.def.sort).toBeNull();
    expect(s.def.show).toEqual([]);
    expect(RU[s.name]).toBeTruthy();
    expect(RU[s.alias!]).toBeTruthy();
  });
});

test('the reused rules carry the numbers of the plan', () => {
  const one = (id: string) => atomOf(id).def.tree.children[0] as { predicateKey: string; params?: Record<string, unknown>; negated?: boolean };
  expect(one('b-streak')).toMatchObject({ predicateKey: 'dividend_growth', params: { minConsecutiveYears: 5 } });
  expect(one('b-growth')).toMatchObject({ predicateKey: 'dividend_growth_5y', params: { minGrowth5YPct: 4 } });
  expect(one('b-1099')).toMatchObject({ predicateKey: 'k1_partnership', negated: true });
  expect(one('b-yield')).toMatchObject({ predicateKey: 'column', params: { col: 'distRate', expr: '>=2.5' } });
});

test('High ROIC on AAA, BBB, CCC: the latest year decides, no annual numbers is no data', () => {
  const withAnnual = (p: Position, operatingIncome: number): Position => ({ ...p, annual: { end: ['2025-12-31'], revenue: [1], netIncome: [1], fcf: [1], debt: [150], cash: [50], equity: [100], operatingIncome: [operatingIncome], taxRate: [0.2], sharesDiluted: [] } }) as Position;
  const rows = [withAnnual(AAA, 50), withAnnual(BBB, 20), CCC]; // 20% and 8%, CCC has no annual
  const hits = rows.filter((p) => evaluateFilterTree(liveTree(atomOf('b-roic').def.tree), p, registry).matched).map((p) => p.symbol);
  expect(hits).toEqual(['AAA']);
});

test('True net buyback and Shareholder yield on AAA, BBB, CCC: falling counts match, rising fail, no counts or no yield is no data', () => {
  const withShares = (p: Position, sharesDiluted: number[], shareholderYield: number): Position => ({ ...p, buy: { ...(p.buy ?? {}), fields: { ...(p.buy?.fields ?? {}), shareholderYield } }, annual: { end: ['2025-12-31'], revenue: [1], netIncome: [1], fcf: [1], debt: [1], cash: [1], equity: [1], operatingIncome: [1], taxRate: [0.2], sharesDiluted } }) as Position;
  const rows = [withShares(AAA, [95, 100, 100, 100, 100, 100], 6), withShares(BBB, [110, 100, 100, 100, 100, 100], 1), CCC];
  const hit = (id: string) => rows.filter((p) => evaluateFilterTree(liveTree(atomOf(id).def.tree), p, registry).matched).map((p) => p.symbol);
  expect(hit('b-buyback')).toEqual(['AAA']); // AAA -5% and -5%, BBB +10%, CCC has no counts
  expect(hit('b-shyield')).toEqual(['AAA']); // AAA 6, BBB 1, CCC has no yield
});

test('atoms on AAA, BBB, CCC: a single atom, two joined with AND, two with OR', () => {
  expect(atomHits('b-streak')).toEqual(['AAA', 'CCC']);
  expect(atomHits('b-payout')).toEqual(['AAA', 'CCC']);
  expect(atomHits('b-beta')).toEqual(['AAA']); // CCC has no beta: no data, not a match
  expect(atomHits('b-pe')).toEqual(['AAA']); // BBB 30 fails, CCC has no forward P/E: no data
  expect(atomHits('b-1099')).toEqual(['AAA', 'BBB']);
  expect(atomHits('b-yield')).toEqual(['AAA', 'CCC']);
  const pick = [atomOf('b-streak'), atomOf('b-1099')];
  const run2 = (op: 'AND' | 'OR') => [AAA, BBB, CCC].filter((p) => evaluateFilterTree(liveTree(comboDef(op, pick, {}).tree), p, registry).matched).map((p) => p.symbol);
  expect(run2('AND')).toEqual(['AAA']);
  expect(run2('OR')).toEqual(['AAA', 'BBB', 'CCC']);
});

test('screenGroups: own and shared first, then ready, quality, Hamlin, Bahnsen; the order inside a group is kept', () => {
  const own = [{ id: 'own-1', name: 'Mine', def: DRIPS_DEF }];
  const groups = screenGroups(allScreens(own, null));
  expect(groups.map((g) => g.group)).toEqual(['own', 'ready', 'quality', 'hamlin', 'bahnsen']);
  expect(groups[0]!.screens.map((s) => s.id)).toEqual(['own-1']);
  expect(groups[1]!.screens.map((s) => s.id)).toEqual(['drips', 'trap', 'no-trap', 'k1', 'quality', 'steady']);
  expect(groups[2]!.screens).toEqual(QUALITY_SCREENS.slice());
  expect(groups[3]!.screens.map((s) => s.id)).toEqual(ATOM_IDS.slice(0, 7));
  expect(groups[4]!.screens.map((s) => s.id)).toEqual(ATOM_IDS.slice(7));
  expect(screenGroups(allScreens(own, { name: 'Demo', def: DRIPS_DEF }))[0]!.screens.map((s) => s.id)).toEqual(['shared', 'own-1']);
  expect(screenGroups(READY_SCREENS().filter((s) => s.group === 'bahnsen')).map((g) => g.group)).toEqual(['bahnsen']);
  expect(screenGroups([])).toEqual([]);
});

test('pickState: selected screens, filters by hand (a text or a tree) or nothing; chipNote names the method of an atom', () => {
  expect(pickState(0, {}, null)).toBe('none');
  expect(pickState(0, { beta: '>1' }, null)).toBe('hand');
  expect(pickState(0, { beta: ' ' }, null)).toBe('none');
  expect(pickState(0, {}, K1_DEF.tree)).toBe('hand');
  expect(pickState(2, {}, null)).toBe('some');
  expect(chipNote(READY_SCREENS().find((s) => s.id === 'b-beta')!)).toBe('Bahnsen');
  expect(chipNote(READY_SCREENS().find((s) => s.id === 'q-roic')!)).toBe('');
});

test('appliedScreens: the clicked one of two screens with the same rules; a screen without rules only when it is selected', () => {
  const shared = { name: 'Demo', def: DRIPS_DEF };
  const view = viewOf(DRIPS_DEF, [], SORT);
  const ids = (pick: string[]) => appliedScreens([], {}, view, shared, pick, 'AND')?.screens.map((s) => s.id);
  expect(ids(['drips'])).toEqual(['drips']);
  expect(ids(['shared'])).toEqual(['shared']);
  const empty = { 'b-beta': { tree: { ...K1_DEF.tree, children: [] }, sort: null, show: [] } };
  const plain = viewOf(empty['b-beta'], [], SORT);
  expect(appliedScreens([], empty, plain, null, [], 'AND')).toBeNull();
  expect(appliedScreens([], empty, plain, null, ['b-beta'], 'AND')?.screens.map((s) => s.id)).toEqual(['b-beta']);
});

test('Clear Filters brings the join mode back to AND, with or without a screen applied', () => {
  const plain = { tab: 'positions' as const, search: '', filters: {}, sort: { key: 'symbol', dir: 1 as const }, hidden: [], screensOwn: [], screenDrafts: {}, screenBefore: null, screenTree: null, screenOp: 'OR' as const };
  expect(clearedView(plain, std).screenOp).toBe('AND');
  const applied = { ...viewOf(DRIPS_DEF, [], SORT), screensOwn: [], screenDrafts: {}, screenBefore: null, screenOp: 'OR' as const };
  expect(clearedView(applied, std).screenOp).toBe('AND');
});
