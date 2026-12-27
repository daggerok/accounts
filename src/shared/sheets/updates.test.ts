/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// fidelity_updates: one fixed row per set, written with no read (review FT7)
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { SheetsClient, setRetrySleep } from './client';
import { fakeSheets, sheetState } from './fake-sheets';
import { DATA_SETS, markUpdated, readMarks, readUpdates, updateRow } from './sync';
import { UPDATES } from './tabs';

beforeAll(() => setRetrySleep(async () => {}));
afterAll(() => setRetrySleep());

const clientOf = (fake: ReturnType<typeof fakeSheets>) => new SheetsClient({ fetch: fake.fetch, getToken: async () => 't', spreadsheetId: 'book' });
const header = UPDATES.columns.slice();
const reads = (fake: ReturnType<typeof fakeSheets>) => fake.calls.filter((c) => c.method === 'GET');

test('each set has its own row: DATA_SETS order from row 2', () => {
  expect(updateRow('summary')).toBe(2);
  expect(updateRow('positions')).toBe(3);
  expect(updateRow('adp')).toBe(2 + DATA_SETS.indexOf('adp'));
  // a new set goes last, so the rows of the sets before it never move
  expect(DATA_SETS[DATA_SETS.length - 1]).toBe('payouts');
  expect(updateRow('closes')).toBe(DATA_SETS.length - 1);
  expect(updateRow('realized')).toBe(DATA_SETS.length);
  expect(updateRow('payouts')).toBe(DATA_SETS.length + 1);
  expect(new Set(DATA_SETS.map(updateRow)).size).toBe(DATA_SETS.length);
});

test('a tab in the old order is laid out once: every mark kept, each set on its row, an unknown set after them', async () => {
  const fake = fakeSheets();
  fake.tabs.fidelity_updates = { sheetId: 7, rows: 1000, frozen: 1, values: [header, ['positions', 'T1'], ['summary', 'T0'], ['adp', 'T2'], ['later_set', 'T8'], ['summary', 'T0b']] };
  await markUpdated(clientOf(fake), ['betas'], 'T3');
  const rows = sheetState(fake.tabs).fidelity_updates!;
  expect(rows[0]).toEqual(header);
  // the last of two rows of one set wins, as upsertById did
  expect(rows[updateRow('summary') - 1]).toEqual(['summary', 'T0b']);
  expect(rows[updateRow('positions') - 1]).toEqual(['positions', 'T1']);
  // a written set's checked_at is its updated_at (review FT3)
  expect(rows[updateRow('betas') - 1]).toEqual(['betas', 'T3', 'T3']);
  expect(rows[updateRow('adp') - 1]).toEqual(['adp', 'T2']);
  expect(rows[updateRow('transactions') - 1]).toEqual([]);
  expect(rows[DATA_SETS.length + 1]).toEqual(['later_set', 'T8']);
  expect(rows).toHaveLength(DATA_SETS.length + 2);
  expect(await readUpdates(clientOf(fake))).toEqual({ summary: 'T0b', positions: 'T1', betas: 'T3', adp: 'T2' });
});

test('two marks at once on a laid-out tab (Fidelity and mykplan): both times stay, and nothing is read first', async () => {
  const fake = fakeSheets();
  await markUpdated(clientOf(fake), ['summary', 'positions'], 'T0');
  const before = fake.calls.length;
  // interleaved: both start before either ends
  await Promise.all([
    markUpdated(clientOf(fake), ['positions'], 'T5', true),
    markUpdated(clientOf(fake), ['adp'], 'T6', true),
  ]);
  const calls = fake.calls.slice(before);
  expect(calls.map((c) => c.method + ' ' + c.url.split('/').pop())).toEqual(['POST values:batchUpdate', 'POST values:batchUpdate']);
  expect(await readUpdates(clientOf(fake))).toEqual({ summary: 'T0', positions: 'T5', adp: 'T6' });
});

test('a laid-out flag with the tab deleted, or a grid shorter than a row: the tab is laid out again', async () => {
  const gone = fakeSheets();
  await markUpdated(clientOf(gone), ['taxes'], 'T4', true);
  expect(sheetState(gone.tabs).fidelity_updates![updateRow('taxes') - 1]).toEqual(['taxes', 'T4', 'T4']);
  expect(await readUpdates(clientOf(gone))).toEqual({ taxes: 'T4' });

  const short = fakeSheets();
  short.tabs.fidelity_updates = { sheetId: 3, rows: 3, frozen: 1, values: [header, ['summary', 'T0'], ['positions', 'T1']] };
  await markUpdated(clientOf(short), ['workforce'], 'T7', true);
  expect(short.tabs.fidelity_updates!.rows).toBeGreaterThanOrEqual(updateRow('workforce'));
  expect(await readUpdates(clientOf(short))).toEqual({ summary: 'T0', positions: 'T1', workforce: 'T7' });
});

test('other errors of the fixed write surface and lay nothing out', async () => {
  const fake = fakeSheets();
  await markUpdated(clientOf(fake), ['summary'], 'T0');
  fake.failures.push({ when: (c) => c.url.endsWith('/values:batchUpdate'), status: 403 });
  const before = reads(fake).length;
  await expect(markUpdated(clientOf(fake), ['positions'], 'T1', true)).rejects.toThrow('403');
  expect(reads(fake).length).toBe(before);
  expect(await readUpdates(clientOf(fake))).toEqual({ summary: 'T0' });
});

// review FT3: a heartbeat tells "checked, nothing new" from "script not running"
test('a set found unchanged gets only checked_at: its updated_at stays, the viewer reads nothing new', async () => {
  const fake = fakeSheets();
  await markUpdated(clientOf(fake), ['summary', 'positions'], 'T0', false);
  const before = fake.calls.length;
  await markUpdated(clientOf(fake), [], 'T9', true, { checked: ['positions'] });
  // one request, nothing read first
  expect(fake.calls.slice(before).map((c) => c.method + ' ' + c.url.split('/').pop())).toEqual(['POST values:batchUpdate']);
  const rows = sheetState(fake.tabs).fidelity_updates!;
  expect(rows[0]).toEqual(['data_set', 'updated_at', 'checked_at']);
  expect(rows[updateRow('summary') - 1]).toEqual(['summary', 'T0', 'T0']);
  expect(rows[updateRow('positions') - 1]).toEqual(['positions', 'T0', 'T9']);
  expect(await readMarks(clientOf(fake))).toEqual({ at: { summary: 'T0', positions: 'T0' }, checked: { summary: 'T0', positions: 'T9' } });
});

test('a tab of two columns (an older script) grows its header; a heartbeat of a set never marked writes nothing on lay-out', async () => {
  const fake = fakeSheets();
  fake.tabs.fidelity_updates = { sheetId: 4, rows: 1000, frozen: 1, values: [['data_set', 'updated_at'], ['summary', 'T0']] };
  await markUpdated(clientOf(fake), [], 'T5', false, { checked: ['summary', 'betas'] });
  const rows = sheetState(fake.tabs).fidelity_updates!;
  expect(rows[0]).toEqual(header);
  expect(rows[updateRow('summary') - 1]).toEqual(['summary', 'T0', 'T5']);
  expect(rows[updateRow('betas') - 1] ?? []).toEqual([]);
  // an older script marks later and leaves the old checked_at beside its newer updated_at: the newer counts
  fake.tabs.fidelity_updates!.values[updateRow('summary') - 1] = ['summary', 'T7', 'T5'];
  expect((await readMarks(clientOf(fake))).checked).toEqual({ summary: 'T7' });
});

test('nothing written and nothing checked: no request', async () => {
  const fake = fakeSheets();
  await markUpdated(clientOf(fake), [], 'T1', true, { checked: [] });
  expect(fake.calls).toHaveLength(0);
});

// owner 2026-12-09 (Sheet audit 7 b): rows and script_version are no longer written; a tab with them is laid out again
test('a tab with the old rows and script_version columns reads fine; the next slow mark lays it out in three columns, marks kept', async () => {
  const fake = fakeSheets();
  const old = ['data_set', 'updated_at', 'checked_at', 'rows', 'script_version'];
  fake.tabs.fidelity_updates = { sheetId: 4, rows: 1000, frozen: 1, values: [old.concat(['', 'my note']), ['summary', 'T0', 'T1', 3, '0.1.1'], ['positions', 'T2', 'T2', 40, '0.1.1']] };
  expect(await readMarks(clientOf(fake))).toEqual({ at: { summary: 'T0', positions: 'T2' }, checked: { summary: 'T1', positions: 'T2' } });
  await markUpdated(clientOf(fake), ['betas'], 'T5', false);
  const rows = sheetState(fake.tabs).fidelity_updates!;
  expect(rows[0]).toEqual(['data_set', 'updated_at', 'checked_at', '', '', '', 'my note']);
  expect(rows[updateRow('summary') - 1]).toEqual(['summary', 'T0', 'T1']);
  expect(rows[updateRow('positions') - 1]).toEqual(['positions', 'T2', 'T2']);
  expect(rows[updateRow('betas') - 1]).toEqual(['betas', 'T5', 'T5']);
  expect(await readMarks(clientOf(fake))).toEqual({ at: { summary: 'T0', positions: 'T2', betas: 'T5' }, checked: { summary: 'T1', positions: 'T2', betas: 'T5' } });
});
