/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// the script trims the empty columns of our tabs once a page load and names on its panel the tabs it left alone
import { beforeEach, expect, test } from 'bun:test';
import { fakeSheets } from '../shared/sheets/fake-sheets';
import { TRANSACTIONS, TXN_SYNCED } from '../shared/sheets/tabs';
import type { TxnStore } from '../shared/transactions';
import { forgetTrims, trimNote, writeKept, type KeptPrints } from './sheets-gm';

// made-up rows only
const store: TxnStore = { version: 1, at: '2026-11-24T17:00:00.000Z', synced: { X1: '2026-11-24' }, rows: [{ account: 'X1', date: '2026-11-03', mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'SYM', qty: 0, net: 1, desc: 'MADE UP ROW', cancelled: false }] };
const memory = () => { let k: KeptPrints | null = null; return { get: () => k, set: (v: KeptPrints) => { k = JSON.parse(JSON.stringify(v)) as KeptPrints; } }; };
const g = { token: 't', expiresAt: Date.now() + 3600_000, spreadsheetId: 'book' };

beforeEach(() => forgetTrims());

test('a 26 columns wide tab is trimmed, one with a note right of its header is kept and named on the panel', async () => {
  const f = fakeSheets();
  f.tabs[TRANSACTIONS.name] = { sheetId: 11, rows: 1000, frozen: 1, cols: 26, values: [TRANSACTIONS.columns.slice()] };
  f.tabs[TXN_SYNCED.name] = { sheetId: 12, rows: 1000, frozen: 1, cols: 26, values: [TXN_SYNCED.columns.concat(['', 'my note'])] };
  expect(await writeKept(['transactions'], { ds: null, store }, g, f.fetch, memory())).toEqual(['transactions']);
  expect(f.tabs[TRANSACTIONS.name]!.cols).toBe(TRANSACTIONS.columns.length);
  expect(f.tabs[TXN_SYNCED.name]!.cols).toBe(26);
  expect(trimNote('book')).toBe(`; empty columns not trimmed in ${TXN_SYNCED.name}: a cell right of the header holds something`);
  expect(trimNote('other')).toBe('');
});

test('a second write of the same page load looks at no tab again', async () => {
  const f = fakeSheets();
  f.tabs[TRANSACTIONS.name] = { sheetId: 11, rows: 1000, frozen: 1, cols: 26, values: [TRANSACTIONS.columns.slice()] };
  const kept = memory();
  await writeKept(['transactions'], { ds: null, store }, g, f.fetch, kept);
  f.calls.length = 0;
  await writeKept(['transactions'], { ds: null, store: { ...store, synced: { X1: '2026-11-25' } } }, g, f.fetch, kept);
  expect(f.calls.some((c) => c.method === 'GET' && /![A-Z]+1:Z$/.test(decodeURIComponent(c.url).split('?')[0]!))).toBe(false);
});
