/// <reference lib="esnext" />
import type { Prefs } from './prefs';
import { combineScreens } from '../../shared/filter-combine';
import { parseTree, sameTree, type FilterGroupNode, type FilterNode, type FilterRuleNode } from '../../shared/filter-tree';
import { t } from './i18n';
import { QUALITY_SCREENS } from './quality-presets';
import type { SharedScreen } from './screen-share';
import { COLUMN_RULE, columnRule, namedRule } from './screen-predicates';

// The ready screens of the 🔍 panel (owner 2026-12-14): each one is a view of the Positions table, a set of filters, a
// sort and the columns it needs, applied in one press. The rules live here, the panel only draws the buttons

/** the keys of Positions a screen sets */
export type ScreenView = Pick<Prefs, 'tab' | 'search' | 'filters' | 'sort' | 'hidden' | 'screenTree'>;

/** the columns a screen needs shown: they leave the hidden list, every other hidden column stays hidden */
const shown = (hidden: readonly string[], keys: readonly string[]): string[] => hidden.filter((k) => keys.indexOf(k) < 0);

/** what a screen sets and the owner can edit (owner 2026-12-14: "we should be able to change it"): the rules as a tree of
 * shared/filter-tree.ts (AND, OR, !; a column filter is the leaf `column`, app/screen-predicates.ts), the sort and the columns
 * it turns on; the page is always Positions and the search is empty */
export interface ScreenDef { tree: FilterGroupNode; sort: { key: string; dir: 1 | -1 } | null; show: string[] }

/** a screen of plain column filters: one AND root with a column rule per key, in the object's own order (the shape of every
 * screen before the trees, 2026-12-16) */
export function treeOfFilters(filters: Record<string, string>): FilterGroupNode {
  return { id: 'n0', kind: 'group', combinator: 'AND', children: Object.keys(filters).map((k, i) => columnRule(`n${i + 1}`, k, filters[k] ?? '')) };
}

const isColumn = (n: FilterNode): n is FilterRuleNode => n.kind === 'rule' && n.predicateKey === COLUMN_RULE;
const exprOf = (r: FilterRuleNode): string => (r.params && r.params.expr !== undefined ? String(r.params.expr) : '');
const colOf = (r: FilterRuleNode): string => (r.params && r.params.col !== undefined ? String(r.params.col) : '');

function liveGroup(g: FilterGroupNode): FilterGroupNode {
  const children: FilterNode[] = [];
  let changed = false;
  g.children.forEach((c) => {
    if (isColumn(c) && exprOf(c).trim() === '') { changed = true; return; }
    const next = c.kind === 'group' ? liveGroup(c) : c;
    if (next !== c) changed = true;
    children.push(next);
  });
  return changed ? { ...g, children } : g;
}

/** the tree without the column rules whose expression is empty (a row just added filters nothing), at any depth; groups stay */
export const liveTree = (tree: FilterGroupNode): FilterGroupNode => liveGroup(tree);

/** a screen as Positions keeps it: the plain column rules on top of an AND root go into the header filters (visible in the
 * header inputs, one per column), the rest stays a tree (pref `screenTree`, null when nothing is left). Both together say
 * what the whole tree says (screens.test.ts, "split equals whole") */
export function splitTree(tree: FilterGroupNode): { filters: Record<string, string>; rest: FilterGroupNode | null } {
  const t = liveTree(tree);
  const filters: Record<string, string> = {};
  if (t.combinator !== 'AND' || t.negated) return { filters, rest: t.children.length ? t : null };
  const others: FilterNode[] = [];
  t.children.forEach((c) => {
    if (isColumn(c) && !c.negated && !Object.prototype.hasOwnProperty.call(filters, colOf(c))) filters[colOf(c)] = exprOf(c);
    else others.push(c);
  });
  return { filters, rest: others.length ? { ...t, children: others } : null };
}

/** a screen of the list: a ready one lives in code, an own one (Save as) in the browser */
export interface Screen { id: string; name: string; own: boolean; def: ScreenDef; alias?: string; shared?: boolean; group?: ScreenGroup }

/** the group of the 🔍 list a screen sits in (owner 2026-12-20): the own and shared ones, the first ready screens, then the atoms of each method */
export type ScreenGroup = 'own' | 'ready' | 'quality' | 'hamlin' | 'bahnsen';
const GROUP_ORDER: readonly ScreenGroup[] = ['own', 'ready', 'quality', 'hamlin', 'bahnsen'];
/** the muted caption of a group (the caller translates it) */
export const GROUP_LABEL: Record<ScreenGroup, string> = { own: 'Your screens', ready: 'Ready screens', quality: 'Quality (Buffett, Munger)', hamlin: 'Hamlin', bahnsen: 'Bahnsen' };

/** the screens split into the groups of the list in the order own, ready, quality, Hamlin, Bahnsen, the order inside a group kept (the
 * shared screen is the first of the own ones, allScreens puts it first); a group with no screen is left out */
export function screenGroups(screens: readonly Screen[]): { group: ScreenGroup; label: string; screens: Screen[] }[] {
  const of = (s: Screen): ScreenGroup => (s.own || s.shared ? 'own' : s.group ?? 'ready');
  return GROUP_ORDER.map((group) => ({ group, label: GROUP_LABEL[group], screens: screens.filter((s) => of(s) === group) })).filter((g) => g.screens.length > 0);
}

/** what the chip of a selected screen adds to its name: the method of the atoms whose names repeat between the groups */
export const chipNote = (s: Screen): string => (s.group === 'hamlin' || s.group === 'bahnsen' ? t(GROUP_LABEL[s.group]) : '');

/** what filters Positions now: `some` selected screens, filters set by `hand`, or `none` */
export function pickState(selected: number, filters: Record<string, string>, tree: FilterGroupNode | null): 'none' | 'hand' | 'some' {
  if (selected > 0) return 'some';
  return tree !== null || Object.values(filters).some((v) => v.trim() !== '') ? 'hand' : 'none';
}

/** the saved own screens and the edits kept for each screen id (pref `screensOwn` and `screenDrafts`) */
export type OwnScreen = { id: string; name: string; def: ScreenDef };
/** localStorage: the own screens this browser and the sheet both had after the last sync (screens-sync.ts) */
export const SCREENS_SYNCED_KEY = 'accounts-screens-synced';

/** a new list of own screens that did not come from the panel (the sheet, another tab of this browser): the edits of a screen
 * that got a new id go with it, the edits of a deleted one are dropped */
export function ownPatch(p: Pick<Prefs, 'screenDrafts' | 'screenPick'>, own: OwnScreen[], moved: Record<string, string> = {}): Pick<Prefs, 'screensOwn' | 'screenDrafts' | 'screenPick'> {
  const drafts: Record<string, ScreenDef> = {};
  Object.keys(p.screenDrafts).forEach((id) => { const to = moved[id] ?? id; if (!/^own-/.test(to) || own.some((o) => o.id === to)) drafts[to] = p.screenDrafts[id]!; });
  return { screensOwn: own, screenDrafts: drafts, screenPick: p.screenPick.map((id) => moved[id] ?? id) };
}

/** the columns the DRIPs screen turns on (owner 2026-12-14: "columns DRIP $ and DRIP must be show", then "I see Non adj, but
 * requested was only DRIP $ and DRIP"): the adjusted ones, named plainly DRIP $ and DRIP (keys `dripAdjUsd` and `dripAdj`),
 * never the Non-adj. ones (`dripUsd`, `drip`) and no other column */
export const DRIPS_COLUMNS: readonly string[] = ['dripAdjUsd', 'dripAdj'];

/**
 * DRIPs (owner 2026-12-14: "all shares with dividends >0 and DRIP $ >0 sort by DRIP $ asc, columns DRIP $ and DRIP must be
 * show"): the securities that pay a dividend and have DRIP money, without K-1 partnerships (step 3), the smallest DRIP $ first, with the
 * DRIP and DRIP $ columns turned on (the adjusted ones; the Dividend filter works on a column that stays as it was)
 */
export const DRIPS_DEF: ScreenDef = {
  tree: { id: 'n0', kind: 'group', combinator: 'AND', children: [columnRule('n1', 'dividendAmount', '>0'), columnRule('n2', 'dripAdjUsd', '>0'), namedRule('n3', 'k1_partnership', true)] },
  sort: { key: 'dripAdjUsd', dir: 1 }, show: DRIPS_COLUMNS.slice(),
};

/** the numbers of the fundamental trap in the ready screens: its defaults, written out so the builder shows them */
export const FUNDAMENTAL_TRAP_PARAMS = { maxDividendGrowth3YPct: 0, minPayoutPct: 100, maxInterestCoverage: 3, minNetDebtGrowth3YPct: 10, minSignals: 2 };

/**
 * Dividends Trap (owner 2026-12-15: "to find bad stocks in our portfolio which we must sell asap"): a high payout rate on a
 * holding that has lost value, the classic trap, as the named rule `dividends_trap` (starting thresholds Dist. rate above 8 and
 * Total % below -10, edited inline), OR a fundamental trap (step 4: 2 of 4 warning signs in the annual numbers and the Stocks
 * criteria), the worst loss first, with those two columns on
 */
export const TRAP_DEF: ScreenDef = {
  tree: { id: 'n0', kind: 'group', combinator: 'OR', children: [namedRule('n1', 'dividends_trap'), namedRule('n2', 'fundamental_dividend_trap', false, { ...FUNDAMENTAL_TRAP_PARAMS })] },
  sort: { key: 'totalGlPct', dir: 1 }, show: ['distRate', 'totalGlPct'],
};

/** No Dividends Trap (owner 2026-12-15), also the spec's "No-Trap Income": the payers that are not a trap, not a fundamental trap
 * (step 4, owner: it excludes that one too and stays tunable) and not a K-1 partnership, the highest rate first. A holding with no
 * Total % is "no data"; a fund is not a fundamental trap, so the screen keeps funds */
export const NO_TRAP_DEF: ScreenDef = {
  tree: { id: 'n0', kind: 'group', combinator: 'AND', children: [
    columnRule('n1', 'dividendAmount', '>0'), namedRule('n2', 'dividends_trap', true),
    namedRule('n3', 'fundamental_dividend_trap', true, { ...FUNDAMENTAL_TRAP_PARAMS }), namedRule('n4', 'k1_partnership', true),
  ] },
  sort: { key: 'distRate', dir: -1 }, show: ['distRate', 'totalGlPct'],
};

/** K-1 in portfolio (step 3): the held partnerships that send a Schedule K-1, the largest first: candidates to sell */
export const K1_DEF: ScreenDef = { tree: { id: 'n0', kind: 'group', combinator: 'AND', children: [namedRule('n1', 'k1_partnership')] }, sort: { key: 'currentValue', dir: -1 }, show: [] };

/** Quality Dividend Compounders (step 4): a dividend grown 10 years in a row by 5% and more over 5 years with a payout up to 75%,
 * free cash flow positive and steady 5 years, no trap and no K-1, the highest rate first */
export const QUALITY_DEF: ScreenDef = {
  tree: { id: 'n0', kind: 'group', combinator: 'AND', children: [
    columnRule('n1', 'dividendAmount', '>0'), namedRule('n2', 'k1_partnership', true), namedRule('n3', 'dividends_trap', true),
    namedRule('n4', 'dividend_growth', false, { minConsecutiveYears: 10, minGrowth5YPct: 5, maxPayoutRatioPct: 75 }),
    namedRule('n5', 'stable_fcf', false, { lookbackYears: 5, maxDrawdownPct: 50 }),
  ] },
  sort: { key: 'distRate', dir: -1 }, show: ['distRate'],
};

/** Steady Base & FCF Growth (step 4): a steady monthly base (lows hold, range within 15%) and free cash flow growing 5% a year, no K-1 */
export const STEADY_DEF: ScreenDef = {
  tree: { id: 'n0', kind: 'group', combinator: 'AND', children: [
    namedRule('n1', 'k1_partnership', true),
    namedRule('n2', 'steady_consolidation', false, { timeframe: 'M', basis: 'candles', maxLowDropPct: 2, maxRangePct: 15 }),
    namedRule('n3', 'fcf_growth', false, { minYoYGrowthPct: 5, minCagr3YPct: 5, requirePositiveFcf: true }),
  ] },
  sort: null, show: [],
};

/** an atom: a ready screen of one rule, the whole screen is an AND group with that single child, no sort, no columns (owner 2026-12-20:
 * "stuff like these for each and individual piece, so I could combine them ... AND or ANY") */
const atom = (rule: FilterRuleNode): ScreenDef => ({ tree: { id: 'n0', kind: 'group', combinator: 'AND', children: [rule] }, sort: null, show: [] });

/** the seven conditions of Hamlin, each a named rule with its default numbers */
const HAMLIN_ATOMS: Screen[] = [
  { id: 'h-yield', name: 'Dividend yield vs SPY', alias: 'YieldSPY', rule: 'dividend_yield_vs_spy' },
  { id: 'h-growth', name: 'Dividend growth 5Y', alias: 'DivGr5Y', rule: 'dividend_growth_5y' },
  { id: 'h-chowder', name: 'Chowder number', alias: 'Chowder', rule: 'chowder_number' },
  { id: 'h-fcf', name: 'FCF covers dividend', alias: 'FCFCover', rule: 'fcf_covers_dividend' },
  { id: 'h-debt', name: 'Low debt', alias: 'LowDebt', rule: 'low_debt' },
  { id: 'h-roe', name: 'ROE average', alias: 'ROEavg', rule: 'roe_avg' },
  { id: 'h-cap', name: 'Market cap at least', alias: 'MCap', rule: 'market_cap_min' },
].map(({ rule, ...s }) => ({ ...s, own: false, group: 'hamlin' as const, def: atom(namedRule('n1', rule)) }));

/** the twelve conditions of Bahnsen the data allows: Meaningful yield is a column rule (Dist. rate), the streak and the growth rate reuse
 * the dividend rules with their numbers, 1099 only is a K-1 rule turned around; the rest are the new named rules */
const BAHNSEN_ATOMS: Screen[] = [
  { id: 'b-yield', name: 'Meaningful yield', alias: 'Yield', rule: columnRule('n1', 'distRate', '>=2.5') },
  { id: 'b-streak', name: 'Dividend streak', alias: 'Streak', rule: namedRule('n1', 'dividend_growth', false, { minConsecutiveYears: 5 }) },
  { id: 'b-growth', name: 'Dividend growth rate', alias: 'GrowRate', rule: namedRule('n1', 'dividend_growth_5y', false, { minGrowth5YPct: 4 }) },
  { id: 'b-payout', name: 'Safe payout', alias: 'SafePay', rule: namedRule('n1', 'payout_ratio_max') },
  { id: 'b-leverage', name: 'Conservative leverage', alias: 'Leverage', rule: namedRule('n1', 'net_debt_to_ebitda_max') },
  { id: 'b-coverage', name: 'Interest coverage', alias: 'IntCov', rule: namedRule('n1', 'interest_coverage_min') },
  { id: 'b-roic', name: 'High ROIC', alias: 'HiROIC', rule: namedRule('n1', 'roic_min') },
  { id: 'b-pe', name: 'Forward P/E', alias: 'FwdPE', rule: namedRule('n1', 'forward_pe_max') },
  { id: 'b-buyback', name: 'True net buyback', alias: 'NetBuyBk', rule: namedRule('n1', 'true_net_buyback') },
  { id: 'b-shyield', name: 'Shareholder yield', alias: 'ShYield', rule: namedRule('n1', 'shareholder_yield_min') },
  { id: 'b-beta', name: 'Low beta', alias: 'LowBeta', rule: namedRule('n1', 'low_beta') },
  { id: 'b-1099', name: '1099 only', alias: '1099', rule: namedRule('n1', 'k1_partnership', true) },
].map(({ rule, ...s }) => ({ ...s, own: false, group: 'bahnsen' as const, def: atom(rule) }));

/** the ready screens in code, in the order of the list */
export const READY_SCREENS = (): Screen[] => [
  { id: 'drips', name: 'DRIPs', alias: 'DRIPs', own: false, def: DRIPS_DEF },
  { id: 'trap', name: 'Dividends Trap', alias: 'DivTrap', own: false, def: TRAP_DEF },
  { id: 'no-trap', name: 'No Dividends Trap', alias: 'NoTrap', own: false, def: NO_TRAP_DEF },
  { id: 'k1', name: 'K-1 in portfolio', alias: 'K-1', own: false, def: K1_DEF },
  { id: 'quality', name: 'Quality Dividend Compounders', alias: 'QualDiv', own: false, def: QUALITY_DEF },
  { id: 'steady', name: 'Steady Base & FCF Growth', alias: 'Steady', own: false, def: STEADY_DEF },
  ...QUALITY_SCREENS,
  ...HAMLIN_ATOMS,
  ...BAHNSEN_ATOMS,
];

/** a screen as the keys of Positions it sets: it replaces the filters, the tree and the search (a screen is the whole view;
 * splitTree puts its plain column rules into the header filters, the rest into `screenTree`), the other hidden columns stay as they are; a screen with no sort (owner 2026-12-15: "we also should be able to remove sort order")
 * leaves the sort of the page alone: `current` is the sort Positions has now */
export function viewOf(def: ScreenDef, hidden: readonly string[], current: ScreenView['sort']): ScreenView {
  const sort = def.sort ?? current;
  const split = splitTree(def.tree);
  return { tab: 'positions', search: '', filters: split.filters, screenTree: split.rest, sort: { key: sort.key, dir: sort.dir }, hidden: shown(hidden, def.show) };
}

const sameSort = (a: ScreenDef['sort'], b: ScreenDef['sort']): boolean => (a === null || b === null ? a === b : a.key === b.key && a.dir === b.dir);

const sameFilters = (a: Record<string, string>, b: Record<string, string>): boolean => {
  const ka = Object.keys(a).sort();
  return ka.join('\n') === Object.keys(b).sort().join('\n') && ka.every((k) => a[k] === b[k]);
};

/** two definitions are the same screen: the same tree (empty rules count for nothing, ids and order of the parts neither),
 * sort and columns, in any order of the columns */
export function sameDef(a: ScreenDef, b: ScreenDef): boolean {
  return sameTree(liveTree(a.tree), liveTree(b.tree)) && sameSort(a.sort, b.sort)
    && a.show.length === b.show.length && a.show.every((k) => b.show.indexOf(k) >= 0);
}

/** the view of Positions is the screen as it was applied: the same page, search, filters, tree and sort, and its columns
 * shown (another hidden column changes nothing); a change by hand turns it off */
export function screenApplied(def: ScreenDef, now: ScreenView): boolean {
  const split = splitTree(def.tree);
  return now.tab === 'positions' && now.search === '' && sameFilters(now.filters, split.filters) && sameTree(now.screenTree, split.rest)
    && (def.sort === null || (now.sort.key === def.sort.key && now.sort.dir === def.sort.dir)) && def.show.every((k) => now.hidden.indexOf(k) < 0);
}

/** the longest tab text of a screen, in letters (owner 2026-12-14: "we will give some short aliases to them, so our design
 * wont jump around depends on different text width", "same for i18n case"): shorter than "Positions" and "Позиции" */
export const ALIAS_MAX = 8;

/** the short text the Positions tab shows for an applied screen: a ready one has its alias (`tr` translates it, the Russian
 * one is held to the same length by a test), an own one its name cut to ALIAS_MAX letters with an ellipsis */
export function tabAlias(s: Screen, tr: (text: string) => string): string {
  if (!s.own && !s.shared) return tr(s.alias ?? s.name);
  const letters = Array.from(s.name);
  return letters.length <= ALIAS_MAX ? s.name : `${letters.slice(0, ALIAS_MAX - 1).join('').trimEnd()}…`;
}

/** what applying a screen changed besides the filters: the columns it turned on (they were hidden) and the sort of before; Clear
 * Filters undoes only that (owner 2026-12-15: a column the owner hid, SEC yield for one, stays hidden "no matter if reset was hit
 * or not", only the columns the screen itself turned on go again) */
export type ScreenBefore = { on: string[]; sort: { key: string; dir: 1 | -1 } } | null;

type Look = Pick<ScreenView, 'hidden' | 'sort'>;

/** the record for a screen about to be applied; a screen applied over another keeps the older sort and adds its columns */
export function takeBefore(def: ScreenDef, now: Look, older: ScreenBefore): NonNullable<ScreenBefore> {
  const on = def.show.filter((k) => now.hidden.indexOf(k) >= 0);
  if (!older) return { on, sort: { key: now.sort.key, dir: now.sort.dir } };
  return { on: older.on.concat(on.filter((k) => older.on.indexOf(k) < 0)), sort: older.sort };
}

export function asBefore(v: unknown): ScreenBefore {
  const b = v as { on?: unknown; sort?: { key?: unknown; dir?: unknown } } | null;
  if (!b || typeof b !== 'object' || !Array.isArray(b.on) || !b.sort || typeof b.sort.key !== 'string' || (b.sort.dir !== 1 && b.sort.dir !== -1)) return null;
  return { on: b.on.filter((x): x is string => typeof x === 'string'), sort: { key: b.sort.key, dir: b.sort.dir } };
}

/** the keys Clear Filters sets: no search, no filters, no tree, no pick and the AND mode again (an OR left over joined the next pick as a union) (never the Funds and Stocks of the Positions head card,
 * `positionsOf`: a view choice, not a filter); with a screen applied also the columns it turned on hidden again and the
 * sort of before (while it is still the screen's own). Without a record (applied before it was kept) the screen's columns that the
 * standard view hides go and the sort becomes the standard one */
export function clearedView(p: Pick<Prefs, 'screensOwn' | 'screenDrafts' | 'screenBefore' | 'tab' | 'search' | 'filters' | 'sort' | 'hidden' | 'screenTree'> & { screenShared?: SharedScreen | null; screenPick?: string[]; screenOp?: ScreenOp }, standard: Look): Partial<Prefs> {
  const shown = appliedScreens(p.screensOwn, p.screenDrafts, p, p.screenShared ?? null, p.screenPick ?? [], p.screenOp ?? 'AND');
  if (!shown) return { search: '', filters: {}, screenTree: null, screenPick: [], screenOp: 'AND' };
  const def = shown.def;
  const before = p.screenBefore ?? { on: def.show.filter((k) => standard.hidden.indexOf(k) >= 0), sort: standard.sort };
  const ownSort = def.sort !== null && p.sort.key === def.sort.key && p.sort.dir === def.sort.dir;
  return {
    search: '', filters: {}, screenTree: null, screenBefore: null, screenPick: [], screenOp: 'AND',
    hidden: p.hidden.concat(before.on.filter((k) => p.hidden.indexOf(k) < 0)),
    sort: ownSort ? { key: before.sort.key, dir: before.sort.dir } : p.sort,
  };
}

/** how several selected screens join: AND or OR */
export type ScreenOp = 'AND' | 'OR';

/** The ↺ button of the panel head (owner 2026-12-18): it takes every selected screen out at once. Nothing selected: nothing to
 * clear, the button is off. The clearing is the same as taking the last screen out by hand (Positions goes back through clearedView) */
export const canClearPick = (selected: readonly Screen[]): boolean => selected.length > 0;

/** the screens selected together run as one view (owner 2026-12-16: "run 2 and / or more in the same run"): the trees under one
 * root with the operator (shared/filter-combine.ts), the sort of the FIRST selected, the columns of all of them in the order of
 * selection without repeats. One screen is itself. It is a view, never a saved screen */
export function comboDef(op: ScreenOp, screens: readonly Screen[], drafts: Record<string, ScreenDef>): ScreenDef {
  const defs = screens.map((s) => defOf(s, drafts));
  if (defs.length === 1) return defs[0]!;
  const show: string[] = [];
  defs.forEach((d) => d.show.forEach((k) => { if (show.indexOf(k) < 0) show.push(k); }));
  return { tree: combineScreens(op, defs.map((d) => liveTree(d.tree))), sort: defs[0]!.sort, show };
}

/** what Positions shows now as a pick of screens: two or more selected (`pick`, in the order of selection) that Positions shows
 * together; or the one selected, also when another screen of the list has the same rules (a shared copy of a ready one), so a
 * second click takes out the one that was clicked; or else the one screen it shows (appliedScreen); the screens, their joined definition and the operator */
export function appliedScreens(own: readonly OwnScreen[], drafts: Record<string, ScreenDef>, now: ScreenView, shared: SharedScreen | null, pick: readonly string[], op: ScreenOp): { screens: Screen[]; def: ScreenDef; op: ScreenOp } | null {
  const all = allScreens(own, shared);
  const chosen = pick.map((id) => all.find((s) => s.id === id)).filter((s): s is Screen => !!s);
  if (chosen.length > 0 && chosen.length === pick.length) {
    const def = comboDef(op, chosen, drafts);
    if (screenApplied(def, now)) return { screens: chosen, def, op };
  }
  const one = appliedScreen(own, drafts, now, shared);
  return one ? { screens: [one], def: defOf(one, drafts), op } : null;
}

/** the Positions tab text of a pick: one screen its alias as before, several the aliases joined with " + " (ALL) or " | " (ANY) */
export const pickAlias = (screens: readonly Screen[], op: ScreenOp, tr: (text: string) => string): string =>
  screens.map((s) => tabAlias(s, tr)).join(op === 'AND' ? ' + ' : ' | ');

/** the name of the screen Positions shows now (the first that is applied, by the values the list shows), else null:
 * the Positions tab takes it as its text (owner 2026-12-14: "instead of Positions txt we should see text DRIPs when filter is applied") */
export function appliedScreen(own: readonly OwnScreen[], drafts: Record<string, ScreenDef>, now: ScreenView, shared: SharedScreen | null = null): Screen | null {
  // a page with no filter is not a screen whose last rule was taken out
  if (now.screenTree === null && Object.keys(now.filters).length === 0) return null;
  return allScreens(own, shared).find((s) => screenApplied(defOf(s, drafts), now)) ?? null;
}

/** what the list shows for a screen: the edit kept in the browser, else the saved or ready one */
export const defOf = (screen: Screen, drafts: Record<string, ScreenDef>): ScreenDef => drafts[screen.id] ?? screen.def;

/** the id of the screen opened from a link or a file */
export const SHARED_ID = 'shared';

/** the screen opened from a link or a file, first in the list: not an own one (screenLabel puts Shared in front of its name) */
export const sharedScreen = (s: SharedScreen): Screen => ({ id: SHARED_ID, name: s.name, own: false, shared: true, def: s.def });

/** the keys to set when the shared screen is replaced or dropped (null): its edit is dropped with it, a new one starts clean */
export function sharedPatch(drafts: Record<string, ScreenDef>, shared: SharedScreen | null): Pick<Prefs, 'screenShared' | 'screenDrafts'> {
  const next = { ...drafts };
  delete next[SHARED_ID];
  return { screenShared: shared, screenDrafts: next };
}

/** the name a screen is drawn with: the ready ones are translated, an own one is its text, a shared one has Shared in front */
export const screenLabel = (s: Screen): string => (s.shared ? `${t('Shared')}: ${s.name}` : s.own ? s.name : t(s.name));

/** the shared screen (when there is one), the ready screens, then the own ones, as one list */
export const allScreens = (own: readonly OwnScreen[], shared: SharedScreen | null = null): Screen[] =>
  (shared ? [sharedScreen(shared)] : []).concat(READY_SCREENS(), own.map((o) => ({ id: o.id, name: o.name, own: true, def: o.def })));

/** the edits of a screen, kept only while they differ from its saved values: an edit changed back disappears */
export function withDraft(drafts: Record<string, ScreenDef>, screen: Screen, def: ScreenDef): Record<string, ScreenDef> {
  const next = { ...drafts };
  if (sameDef(def, screen.def)) delete next[screen.id]; else next[screen.id] = def;
  return next;
}

/** a column turned on for the screen or taken off it again */
export const addShown = (def: ScreenDef, key: string): ScreenDef => (def.show.indexOf(key) < 0 ? { ...def, show: def.show.concat(key) } : def);
export const dropShown = (def: ScreenDef, key: string): ScreenDef => ({ ...def, show: def.show.filter((k) => k !== key) });

/** the next free id of an own screen: `own-1`, `own-2`... never one in use (also not after one was deleted) */
export function newOwnId(own: readonly OwnScreen[]): string {
  const used = own.map((o) => Number(o.id.replace(/^own-/, ''))).filter((n) => Number.isFinite(n));
  return `own-${(used.length ? Math.max(...used) : 0) + 1}`;
}

/** a name the owner typed for Save as: trimmed, empty when nothing is left, cut at 40 characters */
export const cleanName = (name: string): string => name.trim().slice(0, 40);

/** a saved definition from the browser or the sheet, cleaned: unknown shapes give null. A tree is read by parseTree (a bad one
 * drops the screen); a screen saved before the trees has `filters` by column and becomes a flat tree of them */
export function asDef(v: unknown): ScreenDef | null {
  if (!v || typeof v !== 'object') return null;
  const d = v as { tree?: unknown; filters?: unknown; sort?: unknown; show?: unknown };
  let tree: FilterGroupNode | null = null;
  if (d.tree !== undefined) tree = parseTree(d.tree);
  else if (d.filters && typeof d.filters === 'object' && !Array.isArray(d.filters)) {
    const raw = d.filters as Record<string, unknown>;
    const filters: Record<string, string> = {};
    Object.keys(raw).forEach((k) => { const x = raw[k]; if (typeof x === 'string') filters[k] = x; });
    tree = treeOfFilters(filters);
  }
  if (!tree) return null;
  const s = d.sort as ScreenDef['sort'] | undefined;
  if (s !== null && (!s || typeof s.key !== 'string' || (s.dir !== 1 && s.dir !== -1))) return null;
  const show = Array.isArray(d.show) ? d.show.filter((x): x is string => typeof x === 'string') : [];
  return { tree, sort: s === null ? null : { key: s.key, dir: s.dir }, show };
}

export function asDrafts(v: unknown): Record<string, ScreenDef> {
  const out: Record<string, ScreenDef> = {};
  if (v && typeof v === 'object' && !Array.isArray(v)) Object.keys(v).forEach((k) => { const d = asDef((v as Record<string, unknown>)[k]); if (d) out[k] = d; });
  return out;
}

export function asOwn(v: unknown): OwnScreen[] {
  if (!Array.isArray(v)) return [];
  const out: OwnScreen[] = [];
  v.forEach((x) => {
    const o = x as Partial<OwnScreen> | null;
    const def = o ? asDef(o.def) : null;
    const name = o && typeof o.name === 'string' ? cleanName(o.name) : '';
    if (o && typeof o.id === 'string' && /^own-\d+$/.test(o.id) && name && def && !out.some((y) => y.id === o.id)) out.push({ id: o.id, name, def });
  });
  return out;
}

