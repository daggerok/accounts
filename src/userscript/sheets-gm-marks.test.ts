/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// writeKept keeps per spreadsheet whether its fidelity_updates is laid out in DATA_SETS order (review FT7)
import { expect, test } from 'bun:test';
import { fakeSheets } from '../shared/sheets/fake-sheets';
import { updateRow } from '../shared/sheets/sync';
import type { TxnStore } from '../shared/transactions';
import { HEARTBEAT_MS, MARKS_LAYOUT, heartbeatDue, mergeKept, writeKept, type KeptPrints } from './sheets-gm';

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
  const now: KeptPrints = { id: 'book', prints: { summary: 's0', adp: 'a1' }, chunks: { fidelity_transactions: [{ start: 2, count: 1, print: 'p0' }] }, laidOut: true, layout: MARKS_LAYOUT };
  expect(mergeKept(now, 'book', ['summary'], { prints: { summary: 's1', adp: 'old', positions: 'x' }, chunks: {}, laidOut: false })).toEqual({ id: 'book', prints: { summary: 's1', adp: 'a1' }, chunks: { fidelity_transactions: [{ start: 2, count: 1, print: 'p0' }] }, laidOut: true, layout: MARKS_LAYOUT });
  expect(mergeKept(now, 'book', ['transactions'], { prints: { transactions: 't1' }, chunks: { fidelity_transactions: [{ start: 2, count: 2, print: 'p1' }] }, laidOut: true }).chunks).toEqual({ fidelity_transactions: [{ start: 2, count: 2, print: 'p1' }] });
  expect(mergeKept(now, 'book2', ['adp'], { prints: { adp: 'a2' }, chunks: {}, laidOut: true })).toEqual({ id: 'book2', prints: { adp: 'a2' }, chunks: {}, laidOut: true, layout: MARKS_LAYOUT });
  expect(mergeKept(null, 'book', [], { prints: {}, chunks: {}, laidOut: false })).toEqual({ id: 'book', prints: {}, chunks: {}, laidOut: false });
});

// review FT3: the heartbeat of an unchanged set, at most once an hour per set
test('unchanged transactions twice within the hour: one checked_at write, updated_at unchanged; written sets count as checked', async () => {
  const f = fakeSheets();
  const kept = memory();
  const g = { token: 't', expiresAt: Date.now() + 3600_000, spreadsheetId: 'book' };
  const marksWritten = () => f.calls.filter((c) => c.method === 'POST' && c.url.endsWith('/values:batchUpdate') && JSON.stringify(c.body).includes('fidelity_updates')).length;
  const row = () => f.tabs.fidelity_updates!.values[updateRow('transactions') - 1]!;
  expect(await writeKept(['transactions'], { ds: null, store: storeOf(3) }, g, f.fetch, kept)).toEqual(['transactions']);
  const at = row()[1];
  expect(row()).toEqual(['transactions', at, at]);
  expect(kept.get()!.checked!.transactions).toBe(at as string);
  // the same content right after: nothing written, the heartbeat is not due yet
  const before = marksWritten();
  expect(await writeKept(['transactions'], { ds: null, store: storeOf(3) }, g, f.fetch, kept)).toEqual([]);
  expect(marksWritten()).toBe(before);
  // two hours later: one heartbeat, updated_at stays
  kept.set({ ...kept.get()!, checked: { transactions: new Date(Date.now() - 2 * HEARTBEAT_MS).toISOString() } });
  expect(await writeKept(['transactions'], { ds: null, store: storeOf(3) }, g, f.fetch, kept)).toEqual([]);
  expect(marksWritten()).toBe(before + 1);
  expect(row()[1]).toBe(at);
  // the heartbeat time went to checked_at and to storage (the same millisecond as the write may happen in a fast test)
  expect(row()[2]! >= at!).toBe(true);
  expect(kept.get()!.checked!.transactions).toBe(row()[2] as string);
  expect(kept.get()!.checked!.transactions! > new Date(Date.now() - HEARTBEAT_MS).toISOString()).toBe(true);
  // and again within the hour: nothing
  expect(await writeKept(['transactions'], { ds: null, store: storeOf(3) }, g, f.fetch, kept)).toEqual([]);
  expect(marksWritten()).toBe(before + 1);
});

test('heartbeatDue: never checked or an hour ago yes, a minute ago no, a broken time yes', () => {
  const now = Date.parse('2026-12-08T12:00:00.000Z');
  expect(heartbeatDue(undefined, now)).toBe(true);
  expect(heartbeatDue('2026-12-08T11:00:00.000Z', now)).toBe(true);
  expect(heartbeatDue('2026-12-08T11:59:00.000Z', now)).toBe(false);
  expect(heartbeatDue('junk', now)).toBe(true);
});

test('mergeKept keeps the heartbeat times of other sets', () => {
  const now: KeptPrints = { id: 'book', prints: {}, chunks: {}, laidOut: true, checked: { adp: 'A0', summary: 'S0' } };
  expect(mergeKept(now, 'book', [], { prints: {}, chunks: {}, laidOut: true, checked: { summary: 'S1' } }).checked).toEqual({ adp: 'A0', summary: 'S1' });
});

// owner 2026-12-09 (Sheet audit 7 b): a laidOut flag kept for the old five columns is not trusted, so the old tab is laid out again
test('a laidOut flag of the old layout takes the slow way once, which lays the tab out in three columns; then the fast way again', async () => {
  const f = fakeSheets();
  const kept = memory();
  const g = { token: 't', expiresAt: Date.now() + 3600_000, spreadsheetId: 'book' };
  f.tabs.fidelity_updates = { sheetId: 9, rows: 1000, frozen: 1, values: [['data_set', 'updated_at', 'checked_at', 'rows', 'script_version']] };
  kept.set({ id: 'book', prints: {}, chunks: {}, laidOut: true });
  expect(mergeKept(kept.get(), 'book', [], { prints: {}, chunks: {}, laidOut: false }).laidOut).toBe(false);
  await writeKept(['transactions'], { ds: null, store: storeOf(3) }, g, f.fetch, kept);
  // the slow way: the old layout is read once to lay it out again, then the marks are read
  const slow = marksRead(f);
  expect(slow).toBeGreaterThan(0);
  expect(f.tabs.fidelity_updates!.values[0]!.filter((v) => v !== '')).toEqual(['data_set', 'updated_at', 'checked_at']);
  expect(kept.get()).toMatchObject({ laidOut: true, layout: MARKS_LAYOUT });
  await writeKept(['transactions'], { ds: null, store: storeOf(4) }, g, f.fetch, kept);
  expect(marksRead(f)).toBe(slow);
});
