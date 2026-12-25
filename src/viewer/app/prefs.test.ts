/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { QUALITY_KEYS } from './quality-columns';
import { COLUMNS_V, DEFAULT_PREFS, NAV_V, SORT_DEFAULT_V, loadPrefs, migrateNav, withMovedColumns, withReplacedColumns } from './prefs';
import { DEFAULT_HIDDEN, HIDDEN_COLUMNS_BY_V, NEW_COLUMNS_BY_V, NEW_COLUMN_KEYS, RANGE_KEYS } from './position-columns';
import { RANGE_WINDOWS } from '../../shared/price-ranges';

const load = (json: string | null) => loadPrefs({ getItem: () => json });
// the price range columns 1W to 10Y as columns version 12 added them, 1Y as range1y
const RANGES_V12 = ['range1w', 'range1m', 'range1q', 'range6m', 'range1y', 'range2y', 'range3y', 'range5y', 'range10y'];
// since version 14: 52W range % is the 1Y one (owner 2026-12-07: our ranges in ascending order)
const RANGES = RANGE_WINDOWS.map((w) => RANGE_KEYS[w]);
// hidden once by columns version 13: Fidelity's 52W range and the nine ranges of that day
const HIDDEN_13 = ['high52', ...RANGES_V12];
// what that leaves hidden since version 14: range1y is gone, 52W range % stays shown
const HIDDEN_14 = HIDDEN_13.filter((k) => k !== 'range1y');
const DIV_20 = ['fdYield', 'yoc', 'avgDgr5y', 'minDgr5y'];
// the XIRR and TWR columns of version 19
const RATE_19 = ['1y', '2y', '3y', '5y', '10y', 'All'].reduce<string[]>((all, p) => all.concat(`xirr${p}`, `twr${p}`), []);
const TR_17 = ['trAllPct', 'trAllUsd'];
// added hidden by columns version 18 (plan personal-perf-columns PR 3): the TR columns of the 16 periods before All
const TR_18 = ['WTD', '1w', 'MTD', '1m', 'QTD', '1q', '6mtd', '6m', '9mtd', '3q', 'YTD', '1y', '2y', '3y', '5y', '10y'].reduce<string[]>((all, p) => {
  const id = p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
  return all.concat([`tr${id}Pct`, `tr${id}Usd`]);
}, []);
// added hidden by columns version 15 (owner 2026-12-07): the candle levels, ATH % and Sweep
const CANDLES_15 = ['pdlPct', 'pdhPct', 'pwlPct', 'pwhPct', 'pmlPct', 'pmhPct', 'pqlPct', 'pqhPct', 'pylPct', 'pyhPct', 'athPct', 'sweep'];

test('no saved value or broken JSON gives the defaults', () => {
  expect(load(null)).toEqual(DEFAULT_PREFS);
  expect(load('{broken')).toEqual(DEFAULT_PREFS);
});

test('positionsOf is the Positions pill choice, the old screensOf is dropped', () => {
  expect(load(null).positionsOf).toBe('all');
  (['fund', 'stock', 'none'] as const).forEach((k) => expect(load(`{"positionsOf":"${k}"}`).positionsOf).toBe(k));
  expect(load('{"positionsOf":"x"}').positionsOf).toBe('all');
  const old = load('{"screensOf":"stock"}');
  expect(old.positionsOf).toBe('all');
  expect('screensOf' in old).toBe(false);
});

test('scope ids and search must be strings', () => {
  const p = load('{"scope":5,"search":null}');
  expect(p.scope).toEqual(['all']);
  expect(p.search).toBe('');
  expect(load('{"navV":2,"scope":["fidelity:X1",3],"search":"abc"}').scope).toEqual(['fidelity:X1']);
});

test('the navigation of before the tree is moved over once (owner 2026-12-03: one scope tree, pages without a prefix)', () => {
  // the ADP pages: the same page of the tree with the scope ADP
  expect(migrateNav({ tab: 'adpSummary', scope: 'group:Investment' })).toEqual({ navV: NAV_V, tab: 'summary', scope: ['adp'], collapsed: [] });
  expect(migrateNav({ tab: 'adpActivity' })).toEqual({ navV: NAV_V, tab: 'activity', scope: ['adp'], collapsed: [] });
  // a Fidelity page keeps its page; the scope in its old words as ids; the folds as node ids
  expect(migrateNav({ tab: 'positions', scope: 'account:X1', collapsed: ['*', 'Retirement'] })).toEqual({ navV: NAV_V, tab: 'positions', scope: ['fidelity:X1'], collapsed: ['all', 'group:fidelity/Retirement'] });
  expect(migrateNav({ tab: 'taxes', scope: 'group:Investment' }).scope).toEqual(['group:fidelity/Investment']);
  expect(migrateNav({ scope: 'set:X1,X2' }).scope).toEqual(['fidelity:X1', 'fidelity:X2']);
  expect(migrateNav({ scope: 'all' }).scope).toEqual(['all']);
  expect(migrateNav({ scope: 'none' }).scope).toEqual([]);
  // moved once: a kept tree navigation stays as it is (a node id named 'all' is not a group)
  expect(migrateNav({ navV: NAV_V, tab: 'reports', scope: ['adp:401k'], collapsed: ['all', 'adp:401k'] })).toEqual({ navV: NAV_V, tab: 'reports', scope: ['adp:401k'], collapsed: ['all', 'adp:401k'] });
  // the app of before came back for a day (PR 465 reverted PR 448): it kept navV 2 and wrote its own words next to it;
  // those are moved over as well, the folds of both kinds into node ids, each once
  expect(migrateNav({ navV: NAV_V, tab: 'adpSummary', scope: 'x' })).toEqual({ navV: NAV_V, tab: 'summary', scope: ['adp'], collapsed: [] });
  expect(migrateNav({ navV: NAV_V, tab: 'positions', scope: 'set:X1,X2', collapsed: ['all', 'group:fidelity/Retirement', '*', 'Retirement', 'Investment'] }))
    .toEqual({ navV: NAV_V, tab: 'positions', scope: ['fidelity:X1', 'fidelity:X2'], collapsed: ['all', 'group:fidelity/Retirement', 'group:fidelity/Investment'] });
  expect(migrateNav({ navV: NAV_V, tab: 'activity', scope: 'all', collapsed: [] })).toEqual({ navV: NAV_V, tab: 'activity', scope: ['all'], collapsed: [] });
  expect(migrateNav({ navV: NAV_V, tab: 'summary', scope: ['fidelity'], collapsed: ['*'] })).toEqual({ navV: NAV_V, tab: 'summary', scope: ['fidelity'], collapsed: ['all'] });
  // through the store: an old saved choice loads as the new one
  const p = load('{"tab":"adpSummary","scope":"all","collapsed":["Investment"]}');
  expect([p.tab, p.scope, p.collapsed, p.navV]).toEqual(['summary', ['adp'], ['group:fidelity/Investment'], NAV_V]);
});

test('period aliases and junk', () => {
  expect(load('{"period":"2Q"}').period).toBe('6M');
  expect(load('{"period":"9M"}').period).toBe('3Q');
  expect(load('{"period":"junk"}').period).toBe('1Y');
});

test('junk choices fall back to the defaults', () => {
  const p = load('{"moversOf":"junk","rangeOf":"junk","accountSort":"junk","tab":"junk"}');
  expect(p.moversOf).toBe('all');
  expect(p.rangeOf).toBe('all');
  expect(p.accountSort).toBe('mine');
  expect(p.tab).toBe('summary');
});

test('column filters and types: only filled strings and known types stay', () => {
  const p = load('{"filters":{"sector":"energy, !tech","lastPrice":"  ","junk":5},"types":{"quantity":"currency","sector":"frequency","x":"nope"}}');
  expect(p.filters).toEqual({ sector: 'energy, !tech' });
  expect(p.types).toEqual({ quantity: 'currency', sector: 'frequency' });
  expect(load('{"filters":["a"],"types":"x"}').filters).toEqual({});
  expect(load('{"filters":["a"],"types":"x"}').types).toEqual({});
});

test('the columns added later start hidden once: by default and for a choice saved before them, never again after', () => {
  expect(NEW_COLUMN_KEYS.length).toBeGreaterThan(40);
  // a new browser: every later column is hidden but the regular DRIP pair (the adjusted order), and so are the two
  // plain DRIP calculations
  expect(DEFAULT_PREFS.hidden).toEqual(NEW_COLUMN_KEYS.concat(['drip', 'dripUsd'], HIDDEN_14, TR_17));
  for (const k of ['drip', 'dripUsd', 'dripAdj', 'dripAdjUsd']) expect(DEFAULT_PREFS.hidden).toContain(k);
  expect(DEFAULT_PREFS.hidden).not.toContain('range52Pct');
  expect(DEFAULT_PREFS.hidden).toContain('dripMinAdj');
  const old = load(JSON.stringify({ hidden: ['sector'] }));
  expect(old.hidden).toEqual(['sector'].concat(NEW_COLUMN_KEYS, HIDDEN_14, TR_17));
  expect(old.columnsV).toBe(COLUMNS_V);
  // turned on after the upgrade: stays on
  const later = load(JSON.stringify({ hidden: ['sector'], columnsV: COLUMNS_V }));
  expect(later.hidden).toEqual(['sector']);
  // seen version 2 with a version-2 column turned on: only the later columns get hidden, the chosen one stays
  const v2 = load(JSON.stringify({ hidden: ['sector'], columnsV: 2 }));
  expect(v2.hidden).toEqual(['sector'].concat(NEW_COLUMNS_BY_V[3]!, NEW_COLUMNS_BY_V[4]!, NEW_COLUMNS_BY_V[5]!, NEW_COLUMNS_BY_V[6]!, NEW_COLUMNS_BY_V[7]!, CANDLES_15, TR_18, RATE_19, DIV_20, 'adjCost', QUALITY_KEYS, HIDDEN_14, TR_17));
  expect(v2.hidden).not.toContain('bid');
  // seen version 3 with a version-3 column turned on and DRIP hidden: only the columns of version 4 and 5 get hidden
  const v3 = load(JSON.stringify({ hidden: ['drip'], columnsV: 3 }));
  expect(v3.hidden).toEqual(['drip', 'dripMin', 'dripMinUsd', 'dripAdjUsd', 'dripMinAdjUsd', 'dripAdj', 'dripMinAdj', ...CANDLES_15, ...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS, ...HIDDEN_14, ...TR_17]);
  // seen version 4 with Min. DRIP turned on: only the two adjusted columns get hidden
  expect(load(JSON.stringify({ hidden: [], columnsV: 4 })).hidden).toEqual(['dripAdjUsd', 'dripMinAdjUsd', 'dripAdj', 'dripMinAdj', ...CANDLES_15, ...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS, ...HIDDEN_14, ...TR_17]);
  // seen version 5: only the adjusted shares of versions 6 and 7 get hidden
  expect(load(JSON.stringify({ hidden: [], columnsV: 5 })).hidden).toEqual(['dripAdj', 'dripMinAdj', ...CANDLES_15, ...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS, ...HIDDEN_14, ...TR_17]);
  expect(load(JSON.stringify({ hidden: [], columnsV: 6 })).hidden).toEqual(['dripMinAdj', ...CANDLES_15, ...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS, ...HIDDEN_14, ...TR_17]);
  expect(load(JSON.stringify({ hidden: [], columnsV: 7 })).hidden).toEqual([...CANDLES_15, ...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS, ...HIDDEN_14, ...TR_17]);
  expect(load(JSON.stringify({ hidden: [], columnsV: 13 })).hidden).toEqual([...CANDLES_15, ...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS, ...TR_17]);
  expect(load(JSON.stringify({ hidden: [], columnsV: 15 })).hidden).toEqual([...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS, ...TR_17]);
});

test('ADP pages keep their own periods, apart from the Fidelity ones (owner 2026-11-30)', () => {
  const p = load('{"period":"3M","activityPeriod":"1M","adpPeriod":"1Y","adpActivityPeriod":"All"}');
  expect([p.period, p.adpPeriod, p.activityPeriod, p.adpActivityPeriod]).toEqual(['3M', '1Y', '1M', 'All']);
  // nothing saved for the ADP pages yet: their defaults, never the Fidelity choice
  const q = load('{"period":"3M","activityPeriod":"1M"}');
  expect([q.adpPeriod, q.adpActivityPeriod]).toEqual([DEFAULT_PREFS.adpPeriod, DEFAULT_PREFS.adpActivityPeriod]);
  expect(load('{"adpPeriod":"junk","adpActivityPeriod":"junk"}').adpPeriod).toBe('1Y');
});

test('a saved view that still lists the removed F column loads without it (owner 2026-12-09)', () => {
  const old = load(JSON.stringify({ hidden: ['fundamentals', 'sector'], columns: ['fundamentals', 'drip', 'symbol'], columnsV: 15, sort: { key: 'fundamentals', dir: 1 }, filters: { fundamentals: 'x', sector: 'y' }, types: { fundamentals: 'text' } }));
  expect(old.hidden).toEqual(['sector', ...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS, ...TR_17]);
  expect(old.columns).toEqual(['drip', 'symbol']);
  expect(old.sort).toEqual(DEFAULT_PREFS.sort);
  expect(old.filters).toEqual({ sector: 'y' });
  expect(old.types).toEqual({});
  // an old version no longer puts it first, and a view without it is left as it is
  const v7 = load(JSON.stringify({ hidden: ['sector'], columns: ['drip', 'symbol'], columnsV: 7 }));
  expect(v7.columns).not.toContain('fundamentals');
  expect(load(JSON.stringify({ columns: ['drip'], columnsV: 15 })).columns).toEqual(['drip']);
  expect(DEFAULT_HIDDEN).not.toContain('fundamentals');
});

test('the positions sort starts by Market cap, largest first; a sort saved before version 9 gets it once, a later one is kept', () => {
  expect(DEFAULT_PREFS.sort).toEqual({ key: 'marketCap', dir: -1 });
  expect(load('{}').sort).toEqual({ key: 'marketCap', dir: -1 });
  // the owner's DRIP $ sort, saved with columns version 8: replaced once
  expect(load(JSON.stringify({ sort: { key: 'dripAdjUsd', dir: 1 }, columnsV: 8 })).sort).toEqual({ key: 'marketCap', dir: -1 });
  expect(load(JSON.stringify({ sort: { key: 'dripAdjUsd', dir: 1 } })).sort).toEqual({ key: 'marketCap', dir: -1 });
  // chosen after the upgrade: kept, also ascending
  expect(load(JSON.stringify({ sort: { key: 'dripAdjUsd', dir: 1 }, columnsV: SORT_DEFAULT_V })).sort).toEqual({ key: 'dripAdjUsd', dir: 1 });
  expect(load(JSON.stringify({ sort: { key: 'marketCap', dir: 1 }, columnsV: COLUMNS_V })).sort).toEqual({ key: 'marketCap', dir: 1 });
  // broken: the default
  expect(load(JSON.stringify({ sort: { key: 'x', dir: 2 }, columnsV: COLUMNS_V })).sort).toEqual({ key: 'marketCap', dir: -1 });
  expect(load(JSON.stringify({ columnsV: 8 })).columnsV).toBe(COLUMNS_V);
});

test('the tax year of Fidelity Taxes: a four-digit year, else the newest one', () => {
  expect(load('{"taxYear":"2025"}').taxYear).toBe('2025');
  expect(load('{"taxYear":"25"}').taxYear).toBe('');
  expect(load('{"taxYear":2025}').taxYear).toBe('');
  expect(load('{"realizedPeriod":"month"}').realizedPeriod).toBe('MTD');
  expect(load('{"realizedPeriod":"today"}').realizedPeriod).toBe('1W');
  expect(load('{"realizedPeriod":"year"}').realizedPeriod).toBe('YTD');
  expect(load('{"realizedPeriod":"3Q","taxIncomePeriod":"MTD","taxPayPeriod":"2M"}')).toMatchObject({ realizedPeriod: '3Q', taxIncomePeriod: 'MTD', taxPayPeriod: '2M' });
  expect(load('{"taxIncomePeriod":"x"}')).toMatchObject({ taxIncomePeriod: 'YTD', taxPayPeriod: 'YTD' });
  expect(load('{"realizedPeriod":"week"}').realizedPeriod).toBe('YTD');
  expect(load('{}').realizedPeriod).toBe('YTD');
  expect(load('{"closedFrame":"year:2025","closedFrom":"2026-01-02","closedTo":"2026-02-03"}')).toMatchObject({ closedFrame: 'year:2025', closedFrom: '2026-01-02', closedTo: '2026-02-03' });
  expect(load('{"closedFrame":"week","closedFrom":"x","closedTo":5}')).toMatchObject({ closedFrame: 'ytd', closedFrom: '', closedTo: '' });
  expect(load('{"closedPeriod":"today"}').closedFrame).toBe('ytd'); // the old saved choice is dropped
  expect(load('{"tab":"taxes"}').tab).toBe('taxes');
  expect(load('{"tab":"lookthrough"}').tab).toBe('summary'); // a saved id of no page (Defunds before its rename)
});

test('a view saved before version 10 gets 52w $ and 52w % right after DRIP; a default or later order is left as it is', () => {
  expect(withMovedColumns(['symbol', 'dripAdj', 'lastPrice', 'high52', 'sector'], 9)).toEqual(['symbol', 'dripAdj', ...RANGES_V12, 'range52Pct', 'high52', 'high52Pct', 'lastPrice', 'sector']);
  expect(withMovedColumns([], 9)).toEqual([]); // the default order has them there already
  expect(withMovedColumns(['high52', 'sector'], 9)).toEqual(['range52Pct', 'high52', 'sector']); // no DRIP in the order: the ranges stay out; 52W range % before 52W range (version 13)
  expect(withMovedColumns(['symbol', 'dripAdj', 'lastPrice', 'high52'], 10)).toEqual(['symbol', 'dripAdj', ...RANGES_V12, 'lastPrice', 'range52Pct', 'high52']);
});

test('a view saved before version 11 gets the 52W range back right after Market cap, also one moved next to DRIP in version 10', () => {
  expect(withMovedColumns(['dripAdj', 'high52', 'high52Pct', 'lastPrice', 'marketCap', 'sector'], 10)).toEqual(['dripAdj', ...RANGES_V12, 'high52Pct', 'lastPrice', 'marketCap', 'range52Pct', 'high52', 'sector']);
  // loaded, it goes on through version 14: 52W range % in the place of 1Y range
  expect(load(JSON.stringify({ columns: ['dripAdj', 'high52', 'lastPrice', 'marketCap', 'sector'], columnsV: 9 })).columns).toEqual(['dripAdj', ...RANGES, 'high52Pct', 'lastPrice', 'marketCap', 'high52', 'sector']);
  expect(withMovedColumns(['dripAdj', 'high52', 'marketCap'], 11)).toEqual(['dripAdj', ...RANGES_V12, 'range52Pct', 'high52', 'marketCap']);
});

test('a view saved before version 12 gets the price ranges 1W to 10Y right after DRIP; hidden columns stay as they were', () => {
  RANGES_V12.forEach((k) => expect(NEW_COLUMN_KEYS).not.toContain(k));
  expect(withMovedColumns(['symbol', 'dripAdjUsd', 'dripAdj', 'lastPrice', 'marketCap', 'high52'], 11)).toEqual(['symbol', 'dripAdjUsd', 'dripAdj', ...RANGES_V12, 'lastPrice', 'marketCap', 'range52Pct', 'high52']);
  // seen version 12: an order with the ranges moved elsewhere by the owner is kept
  const later = ['dripAdj', 'lastPrice', ...RANGES_V12];
  expect(withMovedColumns(later, 12)).toEqual(later);
  expect(withMovedColumns([], 11)).toEqual([]); // the default order has them there already
});

test('version 13 (owner 2026-12-07): 52W range % shown in the place of the 52W range, that one and the nine ranges hidden, once', () => {
  expect(HIDDEN_COLUMNS_BY_V[13]).toEqual(HIDDEN_13);
  // the order of version 13 alone: 52W range % before the 52W range
  expect(withMovedColumns(['dripAdj', ...RANGES_V12, 'marketCap', 'high52'], 12)).toEqual(['dripAdj', ...RANGES_V12, 'marketCap', 'range52Pct', 'high52']);
  // a hidden 52W range stays hidden once, no double entry
  expect(load(JSON.stringify({ hidden: ['high52'], columnsV: 12 })).hidden).toEqual(['high52', ...CANDLES_15, ...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS, ...HIDDEN_14.slice(1), ...TR_17]);
});

test('version 14 (owner 2026-12-07): 52W range % is the 1Y one of our ranges, 1W 1M 1Q 6M 52W 2Y 3Y 5Y 10Y, 1Y range gone', () => {
  expect(RANGES).toEqual(['range1w', 'range1m', 'range1q', 'range6m', 'range52Pct', 'range2y', 'range3y', 'range5y', 'range10y']);
  // a new browser and Default in the columns window: 52W range % shown, the other eight and Fidelity's 52W range hidden
  expect(HIDDEN_14.every((k) => DEFAULT_PREFS.hidden.indexOf(k) >= 0)).toBe(true);
  expect(DEFAULT_PREFS.hidden).not.toContain('range52Pct');
  expect(DEFAULT_PREFS.hidden).not.toContain('range1y');
  // v12 -> v14: the owner's view saved with version 12, the ranges shown after DRIP, the 52W range after Market cap
  const v12 = { columns: ['symbol', 'dripAdjUsd', 'dripAdj', ...RANGES_V12, 'lastPrice', 'marketCap', 'high52', 'sector'], hidden: ['sector', 'dripMin'], columnsV: 12 };
  const from12 = load(JSON.stringify(v12));
  expect(from12.columns).toEqual(['symbol', 'dripAdjUsd', 'dripAdj', ...RANGES, 'lastPrice', 'marketCap', 'high52', 'sector']);
  expect(from12.hidden).toEqual(['sector', 'dripMin', ...CANDLES_15, ...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS, ...HIDDEN_14, ...TR_17]);
  expect(from12.columnsV).toBe(COLUMNS_V);
  // v13 -> v14: as version 13 left it, 52W range % after Market cap and 1Y range hidden
  const v13 = { columns: ['symbol', 'dripAdjUsd', 'dripAdj', ...RANGES_V12, 'lastPrice', 'marketCap', 'range52Pct', 'high52', 'sector'], hidden: ['sector', 'dripMin', ...HIDDEN_13], columnsV: 13 };
  const from13 = load(JSON.stringify(v13));
  expect(from13.columns).toEqual(from12.columns);
  expect(from13.hidden).toEqual(['sector', 'dripMin', ...HIDDEN_14, ...CANDLES_15, ...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS, ...TR_17]);
  // v14 unchanged: loaded again it stays as it is
  expect(load(JSON.stringify(from13))).toEqual(from13);
  // a later manual choice is kept: 52W range % hidden or moved by the owner after version 14
  const mine = { ...from13, hidden: ['sector', 'range52Pct'], columns: ['range52Pct', ...from13.columns.filter((k) => k !== 'range52Pct')] };
  expect(load(JSON.stringify(mine)).hidden).toEqual(['sector', 'range52Pct']);
  expect(load(JSON.stringify(mine)).columns).toEqual(mine.columns);
  // hidden by the owner after version 13 stays hidden; a 1Y range the owner turned on after version 13 shows 52W range %
  expect(load(JSON.stringify({ ...v13, hidden: ['range52Pct', ...HIDDEN_13] })).hidden).toEqual(['range52Pct', ...HIDDEN_14, ...CANDLES_15, ...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS, ...TR_17]);
  expect(load(JSON.stringify({ ...v13, hidden: ['range52Pct', ...HIDDEN_14] })).hidden).toEqual([...HIDDEN_14, ...CANDLES_15, ...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS, ...TR_17]);
  // the sort, the filter and the type of 1Y range go over to 52W range %; a filter of its own wins
  const sorted = load(JSON.stringify({ ...v13, sort: { key: 'range1y', dir: 1 }, filters: { range1y: '>50', sector: 'tech' }, types: { range1y: 'percent' } }));
  expect([sorted.sort, sorted.filters, sorted.types]).toEqual([{ key: 'range52Pct', dir: 1 }, { sector: 'tech', range52Pct: '>50' }, { range52Pct: 'percent' }]);
  expect(load(JSON.stringify({ ...v13, filters: { range1y: '>50', range52Pct: '<=50' } })).filters).toEqual({ range52Pct: '<=50' });
});

test('version 14 without 1Y range in the saved order: 52W range % after the nearest shorter window there, else before the nearest longer one', () => {
  const base = { hidden: [] as string[], sort: { key: 'marketCap', dir: -1 as const }, filters: {}, types: {} };
  expect(withReplacedColumns({ ...base, columns: ['dripAdj', 'range1w', 'range1m', 'marketCap', 'range52Pct', 'range5y'] }, 13).columns).toEqual(['dripAdj', 'range1w', 'range1m', 'range52Pct', 'marketCap', 'range5y']);
  expect(withReplacedColumns({ ...base, columns: ['marketCap', 'range52Pct', 'dripAdj', 'range3y', 'range5y'] }, 13).columns).toEqual(['marketCap', 'dripAdj', 'range52Pct', 'range3y', 'range5y']);
  // no range of ours in the order: left as it is
  expect(withReplacedColumns({ ...base, columns: ['marketCap', 'range52Pct', 'high52'] }, 13).columns).toEqual(['marketCap', 'range52Pct', 'high52']);
  expect(withReplacedColumns({ ...base, columns: [] }, 13).columns).toEqual([]);
  // seen version 14: nothing to do
  const mine = { ...base, columns: ['range1w', 'marketCap', 'range52Pct'] };
  expect(withReplacedColumns(mine, 14)).toEqual(mine);
});

test('version 15 (owner 2026-12-07): the candle levels, ATH % and Sweep come hidden once, after our ranges; a later choice is kept', () => {
  expect(COLUMNS_V).toBeGreaterThanOrEqual(16);
  expect(NEW_COLUMNS_BY_V[15]).toEqual(CANDLES_15);
  CANDLES_15.forEach((k) => expect(DEFAULT_PREFS.hidden).toContain(k));
  // the owner's view of version 14: the twelve hidden once, nothing else moves
  const v14 = { columns: ['symbol', 'dripAdj', ...RANGES, 'lastPrice'], hidden: ['sector'], columnsV: 14 };
  const from14 = load(JSON.stringify(v14));
  expect(from14.hidden).toEqual(['sector', ...CANDLES_15, ...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS, ...TR_17]);
  expect(from14.columns).toEqual(v14.columns);
  // turned on after version 15: stays on
  expect(load(JSON.stringify({ ...from14, hidden: ['sector'] })).hidden).toEqual(['sector']);
});

test('version 16 (owner 2026-12-14): All TR % and All TR $ sit right after Sweep; a later choice is kept', () => {
  // a view saved at version 15 with Sweep in its order: the two right after it, shown
  const v15 = { columns: ['symbol', 'dripAdj', 'athPct', 'sweep', 'todayGlPct', 'trAllUsd', 'lastPrice'], hidden: ['sector'], columnsV: 15 };
  const from15 = load(JSON.stringify(v15));
  // (version 18 puts the other periods right before All TR %)
  expect(from15.columns).toEqual(['symbol', 'dripAdj', 'athPct', 'sweep', ...TR_18, 'trAllPct', 'trAllUsd', ...RATE_19, ...QUALITY_KEYS, 'todayGlPct', 'lastPrice']);
  // version 17 hides them once, in the columns window still; version 18 adds the other periods hidden
  expect(from15.hidden).toEqual(['sector', ...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS, 'trAllPct', 'trAllUsd']);
  expect(from15.columnsV).toBe(COLUMNS_V);
  // moved or hidden by the owner after version 16: stays so
  const mine = { ...from15, columnsV: COLUMNS_V, hidden: ['sector', 'trAllPct'], columns: ['trAllUsd', ...from15.columns.filter((k) => k !== 'trAllUsd')] };
  expect(load(JSON.stringify(mine)).hidden).toEqual(['sector', 'trAllPct']);
  expect(load(JSON.stringify(mine)).columns).toEqual(mine.columns);
});

test('version 17 (owner 2026-12-14): All TR % and All TR $ come hidden, only the owner turns them on; a later choice is kept', () => {
  expect(COLUMNS_V).toBeGreaterThanOrEqual(17);
  expect(DEFAULT_PREFS.columnsV).toBe(COLUMNS_V);
  expect(DEFAULT_PREFS.hidden).toContain('trAllPct');
  expect(DEFAULT_PREFS.hidden).toContain('trAllUsd');
  // a view saved at version 16 had them shown: hidden once, the rest untouched
  const v16 = { columns: ['symbol', 'sweep', 'trAllPct', 'trAllUsd', 'lastPrice'], hidden: ['sector'], columnsV: 16 };
  const from16 = load(JSON.stringify(v16));
  expect(from16.hidden).toEqual(['sector', ...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS, 'trAllPct', 'trAllUsd']);
  expect(from16.columns).toEqual(['symbol', 'sweep', ...TR_18, 'trAllPct', 'trAllUsd', ...RATE_19, 'lastPrice']);
  // turned on after version 17: stays on
  expect(load(JSON.stringify({ ...from16, hidden: ['sector'] })).hidden).toEqual(['sector']);
});

test('version 18 (plan personal-perf-columns PR 3): the TR columns of the 16 other periods come hidden, right before All TR %, in the order of Summary\'s chips', () => {
  expect(COLUMNS_V).toBeGreaterThanOrEqual(18);
  expect(NEW_COLUMNS_BY_V[18]).toEqual(TR_18);
  expect(TR_18).toHaveLength(32);
  TR_18.forEach((k) => expect(DEFAULT_PREFS.hidden).toContain(k));
  // a view saved at version 17 with All TR turned on: the 32 hidden once and placed right before All TR %, All TR stays on
  const v17 = { columns: ['symbol', 'sweep', 'trAllPct', 'trAllUsd', 'lastPrice'], hidden: ['sector'], columnsV: 17 };
  const from17 = load(JSON.stringify(v17));
  expect(from17.hidden).toEqual(['sector', ...TR_18, ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS]);
  expect(from17.columns).toEqual(['symbol', 'sweep', ...TR_18, 'trAllPct', 'trAllUsd', ...RATE_19, 'lastPrice']);
  // All TR % moved by the owner to the front: the periods follow it there
  const front = load(JSON.stringify({ ...v17, columns: ['trAllPct', 'symbol', 'sweep', 'trAllUsd'] }));
  expect(front.columns).toEqual([...TR_18, 'trAllPct', 'symbol', 'sweep', 'trAllUsd', ...RATE_19]);
  // a period turned on after version 18: stays on
  expect(load(JSON.stringify({ ...from17, hidden: ['sector', ...TR_18.filter((k) => k !== 'trYtdPct')] })).hidden).not.toContain('trYtdPct');
});

test('version 19 (owner 2026-12-22): the XIRR and TWR columns come hidden, right after All TR $; a later choice is kept', () => {
  expect(COLUMNS_V).toBe(22);
  expect(DEFAULT_PREFS.columnsV).toBe(22);
  expect(NEW_COLUMNS_BY_V[19]).toEqual(RATE_19);
  RATE_19.forEach((k) => expect(DEFAULT_PREFS.hidden).toContain(k));
  const from18 = load(JSON.stringify({ columns: ['symbol', 'trAllPct', 'trAllUsd', 'lastPrice'], hidden: ['sector'], columnsV: 18 }));
  expect(from18.hidden).toEqual(['sector', ...RATE_19, ...DIV_20, 'adjCost', ...QUALITY_KEYS]);
  expect(from18.columns).toEqual(['symbol', 'trAllPct', 'trAllUsd', ...RATE_19, 'lastPrice']);
  expect(load(JSON.stringify({ ...from18, hidden: ['sector'] })).hidden).toEqual(['sector']);
});

test('versions 20 and 21 (owner 2026-12-22): the dividend columns come hidden after Dist. rate, Adjusted CB after Cost basis', () => {
  DIV_20.concat('adjCost').forEach((k) => expect(DEFAULT_PREFS.hidden).toContain(k));
  const from19 = load(JSON.stringify({ columns: ['symbol', 'costBasisTotal', 'distRate', 'lastPrice'], hidden: [], columnsV: 19 }));
  expect(from19.hidden).toEqual([...DIV_20, 'adjCost', ...QUALITY_KEYS]);
  expect(from19.columns).toEqual(['symbol', 'costBasisTotal', 'adjCost', 'distRate', ...DIV_20, 'lastPrice']);
});

test('tables: the sort, filters and types of a table are read back; a broken part is dropped', () => {
  const tables = { rating: { sort: { key: 'rating', dir: -1 }, filters: { sector: 'tech' }, types: { rating: 'number' } }, bad: { sort: { key: 1 }, filters: 3 }, none: null };
  expect(load(JSON.stringify({ tables })).tables).toEqual({ rating: { sort: { key: 'rating', dir: -1 }, filters: { sector: 'tech' }, types: { rating: 'number' } }, bad: { sort: null, filters: {}, types: {} } });
  expect(load(JSON.stringify({ tables: [1] })).tables).toEqual({});
});

test('screenTree: the tree part of an applied screen, read by parseTree (plan composable-screener, step 1)', () => {
  expect(load(null).screenTree).toBeNull();
  expect(load('{"tab":"positions"}').screenTree).toBeNull();
  const rule = { id: 'r1', kind: 'rule', predicateKey: 'column', params: { col: 'distRate', expr: '>8' } };
  const ok = { id: 'n0', kind: 'group', combinator: 'AND', children: [{ id: 'n1', kind: 'group', combinator: 'AND', negated: true, children: [rule] }] };
  expect<unknown>(load(JSON.stringify({ screenTree: ok })).screenTree).toEqual(ok);
  // four nested groups are one more than a tree may have: dropped
  const deep = { id: 'n0', kind: 'group', combinator: 'AND', children: [{ id: 'n1', kind: 'group', combinator: 'AND', children: [{ id: 'n2', kind: 'group', combinator: 'OR', children: [{ id: 'n3', kind: 'group', combinator: 'AND', children: [] }] }] }] };
  expect(load(JSON.stringify({ screenTree: deep })).screenTree).toBeNull();
});

test('screenPick and screenOp: the screens selected together and how they join (owner 2026-12-16)', () => {
  expect(load(null).screenPick).toEqual([]);
  expect(load(null).screenOp).toBe('AND');
  expect(load(JSON.stringify({ screenPick: ['drips', 3, 'k1'], screenOp: 'OR' })).screenPick).toEqual(['drips', 'k1']);
  expect(load(JSON.stringify({ screenPick: ['drips'], screenOp: 'OR' })).screenOp).toBe('OR');
  expect(load(JSON.stringify({ screenPick: 'x', screenOp: 'XOR' })).screenPick).toEqual([]);
  expect(load(JSON.stringify({ screenOp: 'XOR' })).screenOp).toBe('AND');
});

test('xray is one saved switch, off by default', () => {
  expect([load(null).xray, load('{"xray":true}').xray, load('{"xray":"yes"}').xray]).toEqual([false, true, false]);
});

test('version 22 (owner 2026-12-25): the quality columns come hidden, right before Today %; a later choice is kept', () => {
  expect(NEW_COLUMNS_BY_V[22]).toEqual(QUALITY_KEYS.slice());
  QUALITY_KEYS.forEach((k) => expect(DEFAULT_PREFS.hidden).toContain(k));
  const from21 = load(JSON.stringify({ columns: ['symbol', 'todayGlPct', 'lastPrice'], hidden: ['sector'], columnsV: 21 }));
  expect(from21.hidden).toEqual(['sector', ...QUALITY_KEYS]);
  expect(from21.columns).toEqual(['symbol', ...QUALITY_KEYS, 'todayGlPct', 'lastPrice']);
  expect(load(JSON.stringify({ ...from21, hidden: ['sector'] })).hidden).toEqual(['sector']);
  // the choices of the page /quality come back, a broken one is the default
  expect(load(JSON.stringify({ qualityView: { picks: ['q-safe'], op: 'OR', clear: false, keepNa: true, guide: true } })).qualityView).toEqual({ picks: ['q-safe'], op: 'OR', clear: false, keepNa: true, guide: true });
  expect(load(JSON.stringify({ qualityView: 5 })).qualityView).toEqual(DEFAULT_PREFS.qualityView);
});
