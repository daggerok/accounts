/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { adjusted, closeOn, closesPlan, coveredSince, mergeCloses, packCloses, parseClosesStore, sameCloses, trackedSymbols, workdayOnOrBefore, type ClosesStore, type SymbolCloses } from './closes';
import type { Position } from './model';
import type { Txn } from './transactions';

// made-up tickers, accounts and prices only (public repo): DEMO, DEMB, DEMC, account ···1111
const tx = (p: Partial<Txn>): Txn => ({ account: 'X1111', date: '', mnemonic: '', cat: '', sub: '', dir: '', symbol: 'DEMO', qty: 0, net: 0, desc: '', cancelled: false, ...p });
const buy = (symbol: string, date: string, qty: number, net: number): Txn => tx({ symbol, date, cat: 'TR', sub: 'BY', mnemonic: 'BOT', qty, net });
const sell = (symbol: string, date: string, qty: number, net: number): Txn => tx({ symbol, date, cat: 'TR', sub: 'SL', mnemonic: 'SLD', qty, net });
const pos = (kind: Position['kind'], symbol: string): Position => ({ account: 'X1111', kind, symbol, description: '', fields: {} });
const packed = packCloses([{ date: '2026-01-02', close: 10 }, { date: '2026-01-05', close: 10.5 }, { date: '2026-01-06', close: 10.25 }])!;

test('packCloses keeps the days as offsets from the first one, the closes to 4 decimals', () => {
  expect(packed).toEqual({ from: '2026-01-02', asOf: '2026-01-06', days: [0, 3, 4], closes: [10, 10.5, 10.25] });
  expect(packCloses([])).toBeNull();
  expect(packCloses([{ date: '2026-01-02', close: 0 }, { date: 'bad', close: 5 }])).toBeNull();
  // out of order, a day twice (the last wins), more decimals
  expect(packCloses([{ date: '2026-01-05', close: 1.123456 }, { date: '2026-01-02', close: 2 }, { date: '2026-01-05', close: 1.5 }])).toEqual({ from: '2026-01-02', asOf: '2026-01-05', days: [0, 3], closes: [2, 1.5] });
  expect(packCloses([{ date: '2026-01-02', close: 1.123456 }])!.closes).toEqual([1.1235]);
});

test('closeOn gives the last bar on or before the day, at most 7 days back', () => {
  expect(closeOn(packed, '2026-01-04')).toEqual({ date: '2026-01-02', close: 10 });
  expect(closeOn(packed, '2026-01-05')).toEqual({ date: '2026-01-05', close: 10.5 });
  expect(closeOn(packed, '2026-01-01')).toBeNull();
  expect(closeOn(packed, '2026-01-13')).toEqual({ date: '2026-01-06', close: 10.25 });
  expect(closeOn(packed, '2026-01-20')).toBeNull();
  expect(closeOn(packed, '2026-01-04', 1)).toBeNull();
  expect(closeOn(undefined, '2026-01-04')).toBeNull();
});

test('mergeCloses keeps the stored bars before the fresh ones; adjusted sees a changed overlap', () => {
  const fresh = packCloses([{ date: '2026-01-05', close: 10.5 }, { date: '2026-01-06', close: 10.25 }, { date: '2026-01-07', close: 11 }])!;
  const merged = mergeCloses(packed, fresh);
  expect(merged.days).toEqual([0, 3, 4, 5]);
  expect(merged.closes).toEqual([10, 10.5, 10.25, 11]);
  expect(merged.from).toBe('2026-01-02');
  expect(merged.asOf).toBe('2026-01-07');
  expect(adjusted(packed, fresh)).toBe(false);
  // a 2-for-1 split halves every close before it: the overlap no longer matches
  expect(adjusted(packed, packCloses([{ date: '2026-01-05', close: 5.25 }])!)).toBe(true);
  // within 0.1% is the same close
  expect(adjusted(packed, packCloses([{ date: '2026-01-05', close: 10.505 }])!)).toBe(false);
  expect(adjusted(undefined, fresh)).toBe(false);
  expect(mergeCloses(undefined, fresh)).toBe(fresh);
  // a fresh series that starts before the stored one replaces it
  expect(mergeCloses(fresh, packed)).toEqual(packed);
});

test('trackedSymbols: every ticker with shares in the rows or a position, not the cash core', () => {
  const rows = [
    buy('DEMO', '2026-03-12', 1, -10),
    buy('DEMB', '2026-02-02', 5, -50), sell('DEMB', '2026-05-04', -5, 60),
    buy('SPAXX', '2026-01-05', 100, -100),
    tx({ symbol: 'DEMO', date: '2026-01-15', cat: 'DV', sub: 'VP', mnemonic: 'DIV', net: 1 }), // no shares: does not start it
    { ...buy('DEMX', '2026-01-02', 1, -10), cancelled: true },
  ];
  const positions = [pos('core', 'SPAXX'), pos('position', 'DEMC'), pos('pending', 'Pending activity')];
  expect(trackedSymbols(rows, positions, '2026-12-14')).toEqual([
    { symbol: 'DEMB', from: '2026-01-23', until: '2026-05-14' },
    { symbol: 'DEMC', from: '2026-02-17', until: '2026-12-14' },
    { symbol: 'DEMO', from: '2026-02-17', until: '2026-12-14' },
    { symbol: 'SPY', from: '2025-12-26', until: '2026-12-14' },
  ]);
  // a trailing * is not part of the ticker; a sold ticker held again is tracked to today
  expect(trackedSymbols([buy('DEMB*', '2026-02-02', 5, -50), sell('DEMB', '2026-05-04', -5, 60)], [pos('position', 'DEMB')], '2026-12-14')).toEqual([
    { symbol: 'DEMB', from: '2026-01-23', until: '2026-12-14' }, // the first row is older than 300 days ago
    { symbol: 'SPY', from: '2026-01-23', until: '2026-12-14' },
  ]);
  // a CUSIP row (no ticker) is not askable; only the index is tracked
  expect(trackedSymbols([buy('', '2026-02-02', 5, -50), buy('912828ZZ9', '2026-02-02', 5, -50)], [], '2026-12-14')).toEqual([{ symbol: 'SPY', from: '2026-01-23', until: '2026-12-14' }]);
  // the index is tracked from the earliest row of any ticker to today, also when a SPY row is later and sold
  expect(trackedSymbols([buy('DEMB', '2026-02-02', 5, -50), buy('SPY', '2026-06-01', 1, -10), sell('SPY', '2026-07-01', -1, 11)], [], '2026-12-14').find((t) => t.symbol === 'SPY')).toEqual({ symbol: 'SPY', from: '2026-01-23', until: '2026-12-14' });
  // no rows and no positions: the last 10 days
  expect(trackedSymbols([], [], '2026-12-14')).toEqual([{ symbol: 'SPY', from: '2026-12-04', until: '2026-12-14' }]);
});

test('closesPlan: full when nothing or too little is stored, a top-up when behind, nothing for 7 days after Fidelity had no bars', () => {
  const tracked = [
    { symbol: 'DEMB', from: '2026-01-23', until: '2026-05-14' },
    { symbol: 'DEMC', from: '2026-12-04', until: '2026-12-14' },
    { symbol: 'DEMO', from: '2026-03-02', until: '2026-12-14' },
  ];
  const today = '2026-12-14'; // a Monday
  expect(closesPlan(null, tracked, today)).toEqual({ full: tracked, topUp: [] });
  const series = (from: string, asOf: string): SymbolCloses => packCloses([{ date: from, close: 10 }, { date: asOf, close: 11 }])!;
  const store: ClosesStore = {
    version: 1, at: '2026-12-13T15:00:00.000Z',
    symbols: { DEMO: series('2026-03-02', '2026-12-11'), DEMB: series('2026-01-23', '2026-05-14') },
    asked: { DEMC: '2026-12-12' },
  };
  // DEMO reaches Friday 2026-12-11, the last workday before Monday; DEMB its last row day; DEMC was asked 2 days ago
  expect(closesPlan(store, tracked, today)).toEqual({ full: [], topUp: [] });
  // a day behind -> top-up
  expect(closesPlan({ ...store, symbols: { ...store.symbols, DEMO: series('2026-03-02', '2026-12-10') } }, tracked, today).topUp.map((t) => t.symbol)).toEqual(['DEMO']);
  // a series that starts after the first row -> full again; a weekend start a few days later is not
  expect(closesPlan({ ...store, symbols: { ...store.symbols, DEMO: series('2026-03-13', '2026-12-11') } }, tracked, today).full.map((t) => t.symbol)).toEqual(['DEMO']);
  expect(closesPlan({ ...store, symbols: { ...store.symbols, DEMO: series('2026-03-04', '2026-12-11') } }, tracked, today).full).toEqual([]);
  // the ask is 7 days old: asked again, in full
  expect(closesPlan({ ...store, asked: { DEMC: '2026-12-07' } }, tracked, today).full.map((t) => t.symbol)).toEqual(['DEMC']);
  // a sold ticker only needs its last row day: a series to 2026-05-04 is enough
  expect(closesPlan({ ...store, symbols: { ...store.symbols, DEMB: series('2026-01-23', '2026-05-04') } }, tracked, today).topUp).toEqual([]);
  expect(closesPlan({ ...store, symbols: { ...store.symbols, DEMB: series('2026-01-23', '2026-05-01') } }, tracked, today).topUp.map((t) => t.symbol)).toEqual(['DEMB']);
});

test('a `from` before the first bar (no older bars) is kept by a top-up, and the lookups do not see a bar there', () => {
  const covered = coveredSince(packed, '2025-03-02');
  expect(covered.from).toBe('2025-03-02');
  expect(closeOn(covered, '2025-12-31')).toBeNull();
  expect(closeOn(covered, '2026-01-05')).toEqual({ date: '2026-01-05', close: 10.5 });
  expect(coveredSince(packed, '2025-12-25')).toBe(packed); // within the slack: a weekend, a holiday
  const fresh = packCloses([{ date: '2026-01-06', close: 10.25 }, { date: '2026-01-07', close: 11 }])!;
  const merged = mergeCloses(covered, fresh);
  expect([merged.from, merged.asOf, merged.closes]).toEqual(['2025-03-02', '2026-01-07', [10, 10.5, 10.25, 11]]);
  expect(parseClosesStore({ version: 1, at: '', symbols: { DEMO: merged }, asked: {} })!.symbols.DEMO).toEqual(merged);
});

test('workdayOnOrBefore steps back over a weekend only', () => {
  expect(workdayOnOrBefore('2026-12-13')).toBe('2026-12-11');
  expect(workdayOnOrBefore('2026-12-12')).toBe('2026-12-11');
  expect(workdayOnOrBefore('2026-12-11')).toBe('2026-12-11');
});

test('the stored copy is checked: a broken series or ask is left out; the same content is the same', () => {
  const store: ClosesStore = { version: 1, at: '2026-12-14T15:00:00.000Z', symbols: { DEMO: packed }, asked: { DEMC: '2026-12-12' } };
  expect(parseClosesStore(JSON.stringify(store))).toEqual(store);
  expect(parseClosesStore(store)).toEqual(store);
  expect(parseClosesStore('nope')).toBeNull();
  expect(parseClosesStore({ version: 2, at: '', symbols: {} })).toBeNull();
  const broken = { ...store, symbols: { DEMO: packed, DEMB: { from: '2026-01-02', days: [0, 0], closes: [1, 2] }, DEMX: { from: 'x', days: [0], closes: [1] } }, asked: { DEMC: '2026-12-12', DEMY: 7 } };
  expect(parseClosesStore(broken)).toEqual(store);
  // asOf is the last day, whatever the copy says
  expect(parseClosesStore({ ...store, symbols: { DEMO: { ...packed, asOf: '2030-01-01' } } })!.symbols.DEMO!.asOf).toBe('2026-01-06');
  expect(sameCloses(store, { ...store, at: '2026-12-15T15:00:00.000Z' })).toBe(true);
  expect(sameCloses(store, { ...store, asked: {} })).toBe(false);
  expect(sameCloses(null, store)).toBe(false);
});
