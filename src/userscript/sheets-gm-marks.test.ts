/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// writeKept keeps per spreadsheet whether its fidelity_updates is laid out in DATA_SETS order (review FT7)
import { expect, test } from 'bun:test';
import { fakeSheets } from '../shared/sheets/fake-sheets';
import { updateRow } from '../shared/sheets/sync';
import type { TxnStore } from '../shared/transactions';
import { mergeKept, writeKept, type KeptPrints } from './sheets-gm';

// made-up rows only
const storeOf = (n: number): TxnStore => ({ version: 1, at: '2026-11-24T17:00:00.000Z', synced: { X1: '2026-11-24' }, rows: Array.from({ length: n }, (_, i) => ({ account: 'X1', date: '2026-11-0' + (1 + (i % 9)), mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'SYM' + i, qty: 0, net: i + 1, desc: 'MADE UP ROW ' + i, cancelled: false })) });
const memory = () => { let k: KeptPrints | null = null; return { get: () => k, set: (v: KeptPrints) => { k = JSON.parse(JSON.stringify(v)) as KeptPrints; } }; };
const marksRead = (f: ReturnType<typeof fakeSheets>) => f.calls.filter((c) => c.method === 'GET' && decodeURIComponent(c.url).includes('fidelity_updates!A2')).length;

test('the first write lays fidelity_updates out and keeps that; later marks read nothing; another spreadsheet starts again', async () => {
  const f = fakeSheets();
  const kept = memory();
  const g = { token: 't', expiresAt: Date.now() + 3600_000, spreadsheetId: 'book' };
  expect(await writeKept(['transactions'], { ds: null, store: storeOf(3) }, g, f.fetch, kept)).toEqual(['transactions']);
  expect(kept.get()!.laidOut).toBe(true);
  expect(marksRead(f)).toBe(1);
  expect(f.tabs.fidelity_updates!.values[updateRow('transactions') - 1]![0]).toBe('transactions');
  await writeKept(['transactions'], { ds: null, store: storeOf(4) }, g, f.fetch, kept);
  expect(marksRead(f)).toBe(1);
  expect(kept.get()!.laidOut).toBe(true);
  // nothing new: no mark, the flag stays
  await writeKept(['transactions'], { ds: null, store: storeOf(4) }, g, f.fetch, kept);
  expect(kept.get()!.laidOut).toBe(true);
  // a new spreadsheet: its tab is laid out once more
  const other = fakeSheets();
  await writeKept(['transactions'], { ds: null, store: storeOf(4) }, { ...g, spreadsheetId: 'book2' }, other.fetch, kept);
  expect(marksRead(other)).toBe(1);
  expect(kept.get()).toMatchObject({ id: 'book2', laidOut: true });
});

test('a print another tab stores while this one writes stays (review FT8 scenario A)', async () => {
  const f = fakeSheets();
  const kept = memory();
  const g = { token: 't', expiresAt: Date.now() + 3600_000, spreadsheetId: 'book' };
  await writeKept(['transactions'], { ds: null, store: storeOf(3) }, g, f.fetch, kept);
  // the mykplan tab stores its adp print in the middle of the next Fidelity write (at its first row PUT)
  let once = false;
  const fetcher: typeof f.fetch = async (url, init) => {
    if (!once && (init?.method ?? 'GET') === 'PUT') { once = true; const now = kept.get()!; kept.set({ ...now, prints: { ...now.prints, adp: 'adp-print' } }); }
    return f.fetch(url, init);
  };
  expect(await writeKept(['transactions'], { ds: null, store: storeOf(5) }, g, fetcher, kept)).toEqual(['transactions']);
  expect(once).toBe(true);
  expect(kept.get()!.prints!.adp).toBe('adp-print');
  expect(kept.get()!.prints!.transactions).toBeTruthy();
  expect(kept.get()!.chunks!.fidelity_transactions!.length).toBeGreaterThan(0);
});

test('mergeKept: only this run\'s sets change; another spreadsheet is replaced; laidOut stays known', () => {
  const now: KeptPrints = { id: 'book', prints: { summary: 's0', adp: 'a1' }, chunks: { fidelity_transactions: [{ start: 2, count: 1, print: 'p0' }] }, laidOut: true };
  expect(mergeKept(now, 'book', ['summary'], { prints: { summary: 's1', adp: 'old', positions: 'x' }, chunks: {}, laidOut: false })).toEqual({ id: 'book', prints: { summary: 's1', adp: 'a1' }, chunks: { fidelity_transactions: [{ start: 2, count: 1, print: 'p0' }] }, laidOut: true });
  expect(mergeKept(now, 'book', ['transactions'], { prints: { transactions: 't1' }, chunks: { fidelity_transactions: [{ start: 2, count: 2, print: 'p1' }] }, laidOut: true }).chunks).toEqual({ fidelity_transactions: [{ start: 2, count: 2, print: 'p1' }] });
  expect(mergeKept(now, 'book2', ['adp'], { prints: { adp: 'a2' }, chunks: {}, laidOut: true })).toEqual({ id: 'book2', prints: { adp: 'a2' }, chunks: {}, laidOut: true });
  expect(mergeKept(null, 'book', [], { prints: {}, chunks: {}, laidOut: false })).toEqual({ id: 'book', prints: {}, chunks: {}, laidOut: false });
});
