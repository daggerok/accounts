/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// fidelity_balances_daily edited by rows, not rewritten (review PERF6)
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { ROWS, SIDEBAR } from '../fixtures/grid';
import { buildDataset } from '../parse';
import { mergeDatasets, type Dataset } from '../model';
import { SheetsClient, setRetrySleep } from './client';
import { fakeSheets, sheetState } from './fake-sheets';
import { balanceRows, keepFilled, pushSummary } from './sync';
import { BALANCES, type BalanceRow } from './tabs';

beforeAll(() => setRetrySleep(async () => {}));
afterAll(() => setRetrySleep());

// made-up values only (the grid fixture), a Friday as the day of the numbers
const base = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: 'As of Nov-20-2026 4:01 p.m. ET', builtAt: '2026-11-21T02:00:00.000Z' });
const days = (from: number, to: number): string[] => Array.from({ length: to - from + 1 }, (_, i) => `2026-11-${String(from + i).padStart(2, '0')}`);
const withHistory = (ds: Dataset, list: string[], bump = 0): Dataset => ({ ...ds, history: Object.fromEntries(ds.accounts.map((a, k) => [a.number, list.map((date, i) => ({ date, value: 1000 + 10 * k + i + bump }))])) });
const clientOf = (fake: ReturnType<typeof fakeSheets>) => new SheetsClient({ fetch: fake.fetch, getToken: async () => 't', spreadsheetId: 'book' });
const byDate = (x: BalanceRow, y: BalanceRow): number => (x.date === y.date ? (x.account < y.account ? -1 : 1) : x.date < y.date ? -1 : 1);
// the old way: the whole tab read, merged and written back
const oldWay = async (fake: ReturnType<typeof fakeSheets>, ds: Dataset) => { await clientOf(fake).upsertById(BALANCES, balanceRows(ds), { merge: keepFilled, sort: byDate }); };
const balanceWrites = (fake: ReturnType<typeof fakeSheets>, from: number) => fake.calls.slice(from).filter((c) => c.method !== 'GET' && decodeURIComponent(c.url + JSON.stringify(c.body ?? '')).includes('fidelity_balances_daily'));

test('the usual read: only the changed rows go out in one request, the tab equals the full rewrite', async () => {
  const a = fakeSheets();
  const b = fakeSheets();
  const first = withHistory(base, days(2, 19));
  await pushSummary(clientOf(a), first, () => {});
  await oldWay(b, first);
  expect(sheetState(a.tabs).fidelity_balances_daily).toEqual(sheetState(b.tabs).fidelity_balances_daily);
  // the next read: today's numbers changed, the history the same
  const next: Dataset = { ...first, accounts: first.accounts.map((x) => ({ ...x, balance: (x.balance ?? 0) + 1, todayGl: 3 })) };
  const before = a.calls.length;
  await pushSummary(clientOf(a), next, () => {});
  await oldWay(b, next);
  const writes = balanceWrites(a, before);
  expect(writes.map((c) => c.method + ' ' + c.url.split('/').pop())).toEqual(['POST values:batchUpdate']);
  expect((writes[0]!.body as { data: unknown[] }).data).toHaveLength(1); // today's rows sit next to each other: one range
  expect(sheetState(a.tabs).fidelity_balances_daily).toEqual(sheetState(b.tabs).fidelity_balances_daily);
});

test('a new day is appended under the last row; nothing new writes nothing', async () => {
  const a = fakeSheets();
  const b = fakeSheets();
  const first = withHistory({ ...base, asOf: 'As of Nov-19-2026 4:01 p.m. ET' }, days(2, 18));
  await pushSummary(clientOf(a), first, () => {});
  await oldWay(b, first);
  const next = withHistory(base, days(2, 19));
  let before = a.calls.length;
  await pushSummary(clientOf(a), next, () => {});
  await oldWay(b, next);
  // 17 history days and the Thursday of the first read are stored; the Friday goes in one PUT under the last row,
  // Thursday's rows take their history value in one batch update
  const writes = balanceWrites(a, before);
  expect(writes.map((c) => c.method + ' ' + decodeURIComponent(c.url).split('/').pop()!.split('?')[0])).toEqual(['POST values:batchUpdate', 'PUT fidelity_balances_daily!A' + (2 + 18 * base.accounts.length) + ':H' + (1 + 19 * base.accounts.length)]);
  expect(sheetState(a.tabs).fidelity_balances_daily).toEqual(sheetState(b.tabs).fidelity_balances_daily);
  before = a.calls.length;
  await pushSummary(clientOf(a), next, () => {});
  expect(balanceWrites(a, before)).toEqual([]);
});

test('a backfill of earlier days falls back to the full write, sorted as before', async () => {
  const a = fakeSheets();
  const b = fakeSheets();
  const first = withHistory(base, days(10, 19));
  await pushSummary(clientOf(a), first, () => {});
  await oldWay(b, first);
  const more = withHistory(base, days(2, 19));
  await pushSummary(clientOf(a), more, () => {});
  await oldWay(b, more);
  const rows = sheetState(a.tabs).fidelity_balances_daily!;
  expect(rows).toEqual(sheetState(b.tabs).fidelity_balances_daily);
  expect(rows[1]![0]).toBe('2026-11-02');
});

// a second read a few days later (a Tuesday) that holds one account only
const SECOND = '200000002';
const oneRead = (sidebar: typeof SIDEBAR, number = SECOND) => buildDataset({ rows: ROWS.filter((r) => r.actNum === number), sidebar, asOf: 'As of Nov-24-2026 4:01 p.m. ET', builtAt: '2026-11-24T21:01:00.000Z' });
const todayRows = (ds: Dataset) => balanceRows(ds).filter((r) => r.date === '2026-11-24');

test('an account kept from an earlier read gets no balance row for today', () => {
  const ds = mergeDatasets(base, oneRead(SIDEBAR.filter((s) => s.number === SECOND)));
  expect(ds.accounts).toHaveLength(2);
  expect(todayRows(ds).map((r) => r.account)).toEqual([SECOND]);
});

test('an account listed with its positions not read gets the balance and today only', () => {
  const earlier: Dataset = { ...base, accounts: base.accounts.map((a) => ({ ...a, totalGl: 5, costBasis: 100, cash: 7 })) };
  const picked = 'X10000001'; // the fixture account with a cash position and a cost basis
  const ds = mergeDatasets(earlier, oneRead(SIDEBAR, picked));
  const rows = todayRows(ds);
  expect(rows.map((r) => r.account).sort()).toEqual(ds.accounts.map((a) => a.number).sort());
  const kept = ds.accounts.find((a) => a.number !== picked)!;
  expect([kept.totalGl, kept.costBasis]).toEqual([5, 100]); // the merged copy still holds the old numbers
  const other = rows.find((r) => r.account === kept.number)!;
  expect(other.balance).toBe(kept.balance!);
  expect([other.totalGl, other.costBasis, other.cash]).toEqual([undefined, undefined, undefined]);
  const read = ds.accounts.find((a) => a.number === picked)!;
  const own = rows.find((r) => r.account === picked)!;
  expect([own.totalGl, own.costBasis, own.cash]).toEqual([read.totalGl, read.costBasis, read.cash]);
  expect([own.costBasis, own.cash].every((v) => v !== undefined && v !== 100 && v !== 7)).toBe(true);
});
