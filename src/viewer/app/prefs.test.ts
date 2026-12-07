/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { COLUMNS_V, DEFAULT_PREFS, NAV_V, SORT_DEFAULT_V, loadPrefs, migrateNav, withFirstColumns, withMovedColumns } from './prefs';
import { HIDDEN_COLUMNS_BY_V, NEW_COLUMNS_BY_V, NEW_COLUMN_KEYS, RANGE_KEYS } from './position-columns';
import { RANGE_WINDOWS } from '../../shared/price-ranges';

const load = (json: string | null) => loadPrefs({ getItem: () => json });
// the price range columns 1W to 10Y, in their order (columns version 12)
const RANGES = RANGE_WINDOWS.map((w) => RANGE_KEYS[w]);
// hidden once since columns version 13: Fidelity's 52W range and the nine ranges
const HIDDEN_13 = ['high52', ...RANGES];

test('no saved value or broken JSON gives the defaults', () => {
  expect(load(null)).toEqual(DEFAULT_PREFS);
  expect(load('{broken')).toEqual(DEFAULT_PREFS);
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
  const p = load('{"moversOf":"junk","accountSort":"junk","tab":"junk"}');
  expect(p.moversOf).toBe('all');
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
  expect(DEFAULT_PREFS.hidden).toEqual(NEW_COLUMN_KEYS.filter((k) => k !== 'dripAdj' && k !== 'dripAdjUsd').concat(['drip', 'dripUsd'], HIDDEN_13));
  expect(DEFAULT_PREFS.hidden).not.toContain('dripAdj');
  expect(DEFAULT_PREFS.hidden).toContain('dripMinAdj');
  const old = load(JSON.stringify({ hidden: ['sector'] }));
  expect(old.hidden).toEqual(['sector'].concat(NEW_COLUMN_KEYS, HIDDEN_13));
  expect(old.columnsV).toBe(COLUMNS_V);
  // turned on after the upgrade: stays on
  const later = load(JSON.stringify({ hidden: ['sector'], columnsV: COLUMNS_V }));
  expect(later.hidden).toEqual(['sector']);
  // seen version 2 with a version-2 column turned on: only the later columns get hidden, the chosen one stays
  const v2 = load(JSON.stringify({ hidden: ['sector'], columnsV: 2 }));
  expect(v2.hidden).toEqual(['sector'].concat(NEW_COLUMNS_BY_V[3]!, NEW_COLUMNS_BY_V[4]!, NEW_COLUMNS_BY_V[5]!, NEW_COLUMNS_BY_V[6]!, NEW_COLUMNS_BY_V[7]!, HIDDEN_13));
  expect(v2.hidden).not.toContain('bid');
  // seen version 3 with a version-3 column turned on and DRIP hidden: only the columns of version 4 and 5 get hidden
  const v3 = load(JSON.stringify({ hidden: ['drip'], columnsV: 3 }));
  expect(v3.hidden).toEqual(['drip', 'dripMin', 'dripMinUsd', 'dripAdjUsd', 'dripMinAdjUsd', 'dripAdj', 'dripMinAdj', ...HIDDEN_13]);
  // seen version 4 with Min. DRIP turned on: only the two adjusted columns get hidden
  expect(load(JSON.stringify({ hidden: [], columnsV: 4 })).hidden).toEqual(['dripAdjUsd', 'dripMinAdjUsd', 'dripAdj', 'dripMinAdj', ...HIDDEN_13]);
  // seen version 5: only the adjusted shares of versions 6 and 7 get hidden
  expect(load(JSON.stringify({ hidden: [], columnsV: 5 })).hidden).toEqual(['dripAdj', 'dripMinAdj', ...HIDDEN_13]);
  expect(load(JSON.stringify({ hidden: [], columnsV: 6 })).hidden).toEqual(['dripMinAdj', ...HIDDEN_13]);
  expect(load(JSON.stringify({ hidden: [], columnsV: 7 })).hidden).toEqual(HIDDEN_13);
  expect(load(JSON.stringify({ hidden: [], columnsV: 13 })).hidden).toEqual([]);
});

test('ADP pages keep their own periods, apart from the Fidelity ones (owner 2026-11-30)', () => {
  const p = load('{"period":"3M","activityPeriod":"1M","adpPeriod":"1Y","adpActivityPeriod":"All"}');
  expect([p.period, p.adpPeriod, p.activityPeriod, p.adpActivityPeriod]).toEqual(['3M', '1Y', '1M', 'All']);
  // nothing saved for the ADP pages yet: their defaults, never the Fidelity choice
  const q = load('{"period":"3M","activityPeriod":"1M"}');
  expect([q.adpPeriod, q.adpActivityPeriod]).toEqual([DEFAULT_PREFS.adpPeriod, DEFAULT_PREFS.adpActivityPeriod]);
  expect(load('{"adpPeriod":"junk","adpActivityPeriod":"junk"}').adpPeriod).toBe('1Y');
});

test('a view saved before version 8 gets Fund. shown and first; a later or default view is left as it is', () => {
  expect(withFirstColumns(['fundamentals', 'sector'], ['drip', 'fundamentals', 'sector'], 7)).toEqual({ hidden: ['sector'], columns: ['fundamentals', 'drip', 'sector'] });
  expect(withFirstColumns([], [], 7)).toEqual({ hidden: [], columns: [] }); // the default order has it first already
  expect(withFirstColumns(['fundamentals'], ['drip'], 8)).toEqual({ hidden: ['fundamentals'], columns: ['drip'] });
  const old = load(JSON.stringify({ hidden: ['fundamentals'], columns: ['drip', 'symbol'], columnsV: 7 }));
  expect([old.hidden.indexOf('fundamentals'), old.columns[0]]).toEqual([-1, 'fundamentals']);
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
  expect(load('{"tab":"taxes"}').tab).toBe('taxes');
});

test('a view saved before version 10 gets 52w $ and 52w % right after DRIP; a default or later order is left as it is', () => {
  expect(withMovedColumns(['symbol', 'dripAdj', 'lastPrice', 'high52', 'sector'], 9)).toEqual(['symbol', 'dripAdj', ...RANGES, 'range52Pct', 'high52', 'high52Pct', 'lastPrice', 'sector']);
  expect(withMovedColumns([], 9)).toEqual([]); // the default order has them there already
  expect(withMovedColumns(['high52', 'sector'], 9)).toEqual(['range52Pct', 'high52', 'sector']); // no DRIP in the order: the ranges stay out; 52W range % before 52W range (version 13)
  expect(withMovedColumns(['symbol', 'dripAdj', 'lastPrice', 'high52'], 10)).toEqual(['symbol', 'dripAdj', ...RANGES, 'lastPrice', 'range52Pct', 'high52']);
});

test('a view saved before version 11 gets the 52W range back right after Market cap, also one moved next to DRIP in version 10', () => {
  expect(withMovedColumns(['dripAdj', 'high52', 'high52Pct', 'lastPrice', 'marketCap', 'sector'], 10)).toEqual(['dripAdj', ...RANGES, 'high52Pct', 'lastPrice', 'marketCap', 'range52Pct', 'high52', 'sector']);
  expect(load(JSON.stringify({ columns: ['dripAdj', 'high52', 'lastPrice', 'marketCap', 'sector'], columnsV: 9 })).columns).toEqual(['dripAdj', ...RANGES, 'high52Pct', 'lastPrice', 'marketCap', 'range52Pct', 'high52', 'sector']);
  expect(withMovedColumns(['dripAdj', 'high52', 'marketCap'], 11)).toEqual(['dripAdj', ...RANGES, 'range52Pct', 'high52', 'marketCap']);
});

test('a view saved before version 12 gets the price ranges 1W to 10Y right after DRIP; hidden columns stay as they were', () => {
  expect(RANGES).toEqual(['range1w', 'range1m', 'range1q', 'range6m', 'range1y', 'range2y', 'range3y', 'range5y', 'range10y']);
  RANGES.forEach((k) => expect(NEW_COLUMN_KEYS).not.toContain(k));
  expect(withMovedColumns(['fundamentals', 'dripAdjUsd', 'dripAdj', 'lastPrice', 'marketCap', 'high52'], 11)).toEqual(['fundamentals', 'dripAdjUsd', 'dripAdj', ...RANGES, 'lastPrice', 'marketCap', 'range52Pct', 'high52']);
  // seen version 12: an order with the ranges moved elsewhere by the owner is kept
  const later = ['dripAdj', 'lastPrice', ...RANGES];
  expect(withMovedColumns(later, 12)).toEqual(later);
  expect(withMovedColumns([], 11)).toEqual([]); // the default order has them there already
});

test('version 13 (owner 2026-12-07): 52W range % shown in the place of the 52W range, that one and the nine ranges hidden, once', () => {
  expect(COLUMNS_V).toBe(13);
  expect(DEFAULT_PREFS.columnsV).toBe(13);
  expect(HIDDEN_COLUMNS_BY_V[13]).toEqual(HIDDEN_13);
  // a new browser and Default in the columns window: the ten hidden, 52W range % shown
  HIDDEN_13.forEach((k) => expect(DEFAULT_PREFS.hidden).toContain(k));
  expect(DEFAULT_PREFS.hidden).not.toContain('range52Pct');
  // the owner's view saved with version 12: the ranges shown after DRIP, the 52W range after Market cap, Sector hidden
  const v12 = { columns: ['fundamentals', 'dripAdjUsd', 'dripAdj', ...RANGES, 'lastPrice', 'marketCap', 'high52', 'sector'], hidden: ['sector', 'dripMin'], columnsV: 12 };
  const saved = load(JSON.stringify(v12));
  expect(saved.columns).toEqual(['fundamentals', 'dripAdjUsd', 'dripAdj', ...RANGES, 'lastPrice', 'marketCap', 'range52Pct', 'high52', 'sector']);
  expect(saved.hidden).toEqual(['sector', 'dripMin', ...HIDDEN_13]);
  expect(saved.columnsV).toBe(13);
  // the 52W range moved by the owner: 52W range % goes where it stands
  expect(load(JSON.stringify({ ...v12, columns: ['high52', 'dripAdj', 'marketCap'] })).columns).toEqual(['range52Pct', 'high52', 'dripAdj', 'marketCap']);
  // a hidden 52W range stays hidden once, no double entry
  expect(load(JSON.stringify({ ...v12, hidden: ['high52'] })).hidden).toEqual(HIDDEN_13);
  // already migrated: loaded again it stays as it is, and a later choice of the owner is kept
  expect(load(JSON.stringify(saved))).toEqual(saved);
  const mine = { ...saved, hidden: ['sector', 'range1y'], columns: ['range52Pct', ...saved.columns.filter((k) => k !== 'range52Pct')] };
  expect(load(JSON.stringify(mine)).hidden).toEqual(['sector', 'range1y']);
  expect(load(JSON.stringify(mine)).columns).toEqual(mine.columns);
});
