/// <reference types="bun" />
/// <reference lib="esnext" />
import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { SheetsClient } from '../../shared/sheets/client';
import { fakeSheets, sheetState } from '../../shared/sheets/fake-sheets';
import { SECTOR_PE_TAB } from '../../shared/sector-pe';
import { SECTORS_URL, SECTOR_PE_SEEN_KEY, autoSectorPe, resetSectorPeThrottle, syncSectorPe } from './sector-pe-sync';
import { announceSectorPe } from './sector-pe-notice';
import { notices, notifyOn } from './data';

// the feed of these tests is as of 2026-12-07; a fixed New York day keeps them independent of the real clock
const TODAY = '2026-12-07';
const point = (date: string, pe: number) => ({ date, pe, earningsYield: 100 / pe, forwardPe: null, coverage: 0.9, basis: 'quarter', membership: 'then', method: 1, members: 10, cap: 1000, netIncome: 50 });
const feed = (extra: Record<string, unknown> = {}, nowDate = '2026-12-07') => ({
  asOf: nowDate, ...extra,
  sectors: { tech: { id: 'tech', now: point(nowDate, 30), monthly: [point('2026-10-31', 29), point('2026-11-30', 28)], weekly: [point('2026-12-04', 30)] } },
});
const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m }; };
const answer = (json: unknown, status = 200) => async (url: string) => { expect(url).toBe(SECTORS_URL); return new Response(JSON.stringify(json), { status }); };
const setup = () => {
  const fake = fakeSheets();
  const client = new SheetsClient({ fetch: fake.fetch, getToken: async () => 't', spreadsheetId: 'book' });
  return { fake, client, store: memory() };
};

describe('syncSectorPe', () => {
  test('first run: the tab, its header and every row in few requests, never one a row', async () => {
    const { fake, client, store } = setup();
    const r = await syncSectorPe(client, answer(feed()), store, TODAY);
    expect(r).toEqual({ kind: 'done', added: 4, updated: 0, unchanged: 0, total: 4 });
    const state = sheetState(fake.tabs)['stocks_sector_pe']!;
    expect(state[0]).toEqual(SECTOR_PE_TAB.columns);
    expect(state.map((row) => row[0]).slice(1)).toEqual(['2026-10-31|tech|month', '2026-11-30|tech|month', '2026-12-04|tech|week', '2026-12-07|tech|now']);
    expect(fake.calls.length).toBeLessThan(10);
    expect(fake.calls.filter((c) => c.method === 'PUT' && c.url.includes('/values/')).length).toBe(2);
  });
  test('an unchanged document is skipped with no Sheets call', async () => {
    const { fake, client, store } = setup();
    await syncSectorPe(client, answer(feed()), store, TODAY);
    const before = fake.calls.length;
    expect(await syncSectorPe(client, answer(feed()), store, TODAY)).toEqual({ kind: 'skipped' });
    expect(fake.calls.length).toBe(before);
    expect(JSON.parse(store.m.get(SECTOR_PE_SEEN_KEY)!).sheet).toBe('book');
  });
  test('a new document: now moves to its date, a new month is appended, frozen rows stay, in one batch update plus one append', async () => {
    const { fake, client, store } = setup();
    await syncSectorPe(client, answer(feed()), store, TODAY);
    const next = feed({}, '2026-12-08');
    next.sectors.tech.monthly.push(point('2026-12-31', 31));
    const before = fake.calls.length;
    const r = await syncSectorPe(client, answer(next), store, TODAY);
    expect(r).toEqual({ kind: 'done', added: 1, updated: 1, unchanged: 3, total: 5 });
    const ids = sheetState(fake.tabs)['stocks_sector_pe']!.map((row) => row[0]);
    expect(ids).toEqual(['id', '2026-10-31|tech|month', '2026-11-30|tech|month', '2026-12-04|tech|week', '2026-12-08|tech|now', '2026-12-31|tech|month']);
    const calls = fake.calls.slice(before);
    expect(calls.filter((c) => c.url.endsWith('/values:batchUpdate')).length).toBe(1);
  });
  test('a sheet that already has everything gets no write, but the print is kept', async () => {
    const { fake, client, store } = setup();
    await syncSectorPe(client, answer(feed()), store, TODAY);
    store.m.clear();
    const before = fake.calls.length;
    expect(await syncSectorPe(client, answer(feed()), store, TODAY)).toEqual({ kind: 'done', added: 0, updated: 0, unchanged: 4, total: 4 });
    expect(fake.calls.slice(before).every((c) => c.method === 'GET')).toBe(true);
    expect(store.m.has(SECTOR_PE_SEEN_KEY)).toBe(true);
  });
  test('a feed that is not there (404) or unreachable does nothing and says nothing', async () => {
    const { fake, client, store } = setup();
    expect(await syncSectorPe(client, answer({}, 404), store, TODAY)).toEqual({ kind: 'unavailable' });
    expect(await syncSectorPe(client, async () => { throw new Error('offline'); }, store, TODAY)).toEqual({ kind: 'unavailable' });
    expect(fake.calls.length).toBe(0);
  });
  test('a feed that is there but unreadable is told: broken JSON and an unknown shape', async () => {
    const { fake, client, store } = setup();
    expect(await syncSectorPe(client, async () => new Response('<html>not json', { status: 200 }), store, TODAY)).toEqual({ kind: 'unreadable', problem: 'json' });
    expect(await syncSectorPe(client, answer({ hello: 1 }), store, TODAY)).toEqual({ kind: 'unreadable', problem: 'shape' });
    expect(await syncSectorPe(client, answer({ sectors: {} }), store, TODAY)).toEqual({ kind: 'unreadable', problem: 'shape' });
    expect(fake.calls.length).toBe(0);
  });
  test('a feed the Stocks app stopped updating is still mirrored and says so (FUND2)', async () => {
    const { client, store } = setup();
    // made-up: the document is as of Fri 2026-11-27, today is Tue 2026-12-08
    const old = feed({}, '2026-11-27');
    const r = await syncSectorPe(client, answer(old), store, '2026-12-08');
    expect(r).toEqual({ kind: 'done', added: 4, updated: 0, unchanged: 0, total: 4, stale: '2026-11-27' });
    expect(await syncSectorPe(client, answer(old), store, '2026-12-08')).toEqual({ kind: 'skipped', stale: '2026-11-27' });
    // the same document on the Monday after it is fresh
    expect(await syncSectorPe(client, answer(old), store, '2026-11-30')).toEqual({ kind: 'skipped' });
  });
  test('a failed write reports it, keeps no print, and the next run tries again', async () => {
    const { fake, client, store } = setup();
    fake.failures.push({ when: (c) => c.method === 'PUT' && c.url.includes('/values/') && c.url.includes('A2'), status: 403 }); // not a retried status
    const r = await syncSectorPe(client, answer(feed()), store, TODAY);
    expect(r.kind).toBe('failed');
    expect(store.m.has(SECTOR_PE_SEEN_KEY)).toBe(false);
    expect((await syncSectorPe(client, answer(feed()), store, TODAY)).kind).toBe('done');
  });
});

describe('autoSectorPe and the notices', () => {
  beforeEach(() => { resetSectorPeThrottle(); notices.set([]); notifyOn.set(true); });
  // the stores are shared by every test file of the run: a popup left in `notices` takes the first Esc of the next file
  // that draws the App (ui/Notices.tsx), so the guide test's Esc did not close its window on CI (2026-12-18)
  let ownStorage: unknown = null;
  afterAll(() => {
    notices.set([]);
    notifyOn.set(false);
    const g = globalThis as { localStorage?: unknown };
    if (ownStorage && g.localStorage === ownStorage) delete g.localStorage;
  });
  test('the feed is asked at most every 5 minutes and one run at a time', async () => {
    const { client, store } = setup();
    let asked = 0;
    const fetcher = async () => { asked += 1; return new Response('{}', { status: 404 }); };
    const g = globalThis as { localStorage?: unknown };
    if (g.localStorage == null) { g.localStorage = store; ownStorage = store; }
    const seen: string[] = [];
    await Promise.all([autoSectorPe(() => client, (r) => seen.push(r.kind), 1_000_000, fetcher), autoSectorPe(() => client, (r) => seen.push(r.kind), 1_000_000, fetcher)]);
    await autoSectorPe(() => client, (r) => seen.push(r.kind), 1_000_000 + 60_000, fetcher);
    expect(asked).toBe(1);
    await autoSectorPe(() => client, (r) => seen.push(r.kind), 1_000_000 + 6 * 60_000, fetcher);
    expect(asked).toBe(2);
  });
  test('news is told by its counts, nothing new in one line, a failure and an unknown shape once each, skipped and a 404 not at all', () => {
    announceSectorPe({ kind: 'done', added: 5, updated: 2, unchanged: 1, total: 8 });
    announceSectorPe({ kind: 'done', added: 0, updated: 0, unchanged: 8, total: 8 });
    announceSectorPe({ kind: 'failed', error: 'HTTP 503', signIn: false });
    announceSectorPe({ kind: 'failed', error: 'HTTP 503', signIn: false });
    announceSectorPe({ kind: 'failed', error: 'sign in', signIn: true });
    announceSectorPe({ kind: 'skipped' });
    announceSectorPe({ kind: 'unavailable' });
    const lines = notices.get().map((n) => (n.words ?? []).map((w) => w.key));
    expect(lines.length).toBe(3);
    // the popup list keeps the newest 3: the unknown shape is checked on its own, told once
    notices.set([]);
    announceSectorPe({ kind: 'unreadable', problem: 'shape' });
    announceSectorPe({ kind: 'unreadable', problem: 'shape' });
    expect(notices.get().map((n) => (n.words ?? []).map((w) => w.key))).toEqual([['Sector P/E: sectors.json has an unknown shape, the sheet is not updated']]);
    expect(lines).toContainEqual(['Sector P/E history updated:', '{n} new rows', '{n} updated rows']);
    expect(lines).toContainEqual(['Sector P/E history checked:', 'nothing new in {n} rows']);
    expect(lines).toContainEqual(['Sector P/E history update failed', '{error}']);
  });
  test('a stopped feed is one warning per its last day, before the usual notice', () => {
    announceSectorPe({ kind: 'done', added: 1, updated: 0, unchanged: 3, total: 4, stale: '2026-11-27' });
    announceSectorPe({ kind: 'skipped', stale: '2026-11-27' });
    announceSectorPe({ kind: 'skipped', stale: '2026-11-27' });
    const list = notices.get();
    expect(list.filter((n) => n.level === 'warning').map((n) => (n.words ?? []).map((w) => w.key))).toEqual([['Sector P/E: the Stocks feed stopped', 'its last day is {date}, more than 3 workdays ago']]);
    expect(list.length).toBe(2);
  });
});
