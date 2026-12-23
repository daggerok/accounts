/// <reference types="bun" />
/// <reference lib="esnext" />
// The loader of the published holdings on a made-up brand
import { expect, test } from 'bun:test';
import { ETFS_CRITERIA_URL, STOCKS_CRITERIA_URL } from './criteria-feed';
import { BRANDS_URL, FEED_GAP_MS, FEED_RETRY_MS, INDEX_URL } from './feeds';
import { createLookFeed, fundBase, loadLook, lookFromJson, lookToJson, type LookState } from './look-through-feed';

const NOW = Date.parse('2026-12-15T12:00:00Z');
const BASE = fundBase('Fake-One', 'fake-one', 'FNDA');
const index = { schemaVersion: 1, asOf: new Date(NOW).toISOString(), brands: { 'Fake-One': 'fake-one' }, missing: [], sources: { FNDA: ['Fake-One'] } };
const headers = ['Name', 'Ticker', 'Identifier', 'Weight'];
const page = (rows: string[][], totalRows = 3) => ({ headers, rows, totalRows });
const FILES: Record<string, unknown> = {
  [INDEX_URL]: index,
  [STOCKS_CRITERIA_URL]: { schemaVersion: 1, criteriaVersion: 1, generatedAt: '2026-12-14', asOf: { feed: '2026-12-14', price: null }, defs: [], stops: [], fields: ['ticker', 'sector'], rows: [['AAAA', 'Technology'], ['BBBB', '']] },
  [`${BASE}meta.json`]: { holdings: { pages: ['./holdings/001.json', './holdings/002.json'], asOfDate: '2026-12-14' } },
  [`${BASE}holdings/001.json`]: page([['ALPHA', 'AAAA', '111111118', '50'], ['BETA', 'BBBB', '222222101', '30']]),
  [`${BASE}holdings/002.json`]: page([['Cash', '-', '-', '20']]),
};
const net = (files: Record<string, unknown>) => {
  const asked: string[] = [];
  return { asked, fetcher: async (url: string): Promise<Response> => { asked.push(url); return { ok: url in files, json: async () => files[url] } as unknown as Response; } };
};
const without = (...urls: string[]) => Object.fromEntries(Object.entries(FILES).filter(([u]) => urls.indexOf(u) < 0));

test('a fund of a brand is read completely: its meta and every page, nothing else', async () => {
  const { asked, fetcher } = net(FILES);
  const s = await loadLook(['FNDA'], fetcher, NOW, null);
  const f = s.funds.FNDA!;
  expect([f.status, f.rows.length, f.asOf, f.repo, f.loadedAt]).toEqual(['ok', 3, '2026-12-14', 'Fake-One', NOW]);
  expect(asked.slice().sort()).toEqual([INDEX_URL, STOCKS_CRITERIA_URL, `${BASE}meta.json`, `${BASE}holdings/001.json`, `${BASE}holdings/002.json`].sort());
  expect([s.loadedAt, s.sectors, s.fundTickers]).toEqual([NOW, { AAAA: 'Technology' }, ['FNDA']]);
});

test('a missing page or a wrong row count fails the whole fund, tried again in 10 minutes; earlier complete holdings stay', async () => {
  const broken = without(`${BASE}holdings/002.json`);
  const first = await loadLook(['FNDA'], net(broken).fetcher, NOW, null);
  expect([first.funds.FNDA!.status, first.funds.FNDA!.rows.length, first.loadedAt]).toEqual(['failed', 0, NOW - FEED_GAP_MS + FEED_RETRY_MS]);
  const good = await loadLook(['FNDA'], net(FILES).fetcher, NOW - FEED_GAP_MS, null);
  const kept = await loadLook(['FNDA'], net(broken).fetcher, NOW, good);
  expect(kept.funds.FNDA).toBe(good.funds.FNDA!);
  const short = await loadLook(['FNDA'], net({ ...FILES, [`${BASE}holdings/001.json`]: page([['ALPHA', 'AAAA', '111111118', '50'], ['BETA', 'BBBB', '222222101', '30']], 4) }).fetcher, NOW, null);
  expect(short.funds.FNDA!.status).toBe('failed');
});

test('a fund read less than 6 hours ago is not asked again', async () => {
  const good = await loadLook(['FNDA'], net(FILES).fetcher, NOW, null);
  const { asked, fetcher } = net(FILES);
  const s = await loadLook(['FNDA', 'FNDC'], fetcher, NOW + FEED_RETRY_MS, good);
  expect(asked.filter((u) => u.startsWith(BASE))).toEqual([]);
  expect([s.funds.FNDA, s.loadedAt]).toEqual([good.funds.FNDA!, NOW]);
});

test('what is not there: no brand has it, no holdings or no weights published, the meta does not answer', async () => {
  const { asked, fetcher } = net(FILES);
  expect((await loadLook(['FNDC'], fetcher, NOW, null)).funds.FNDC!.status).toBe('no-brand');
  expect(asked.some((u) => u.indexOf('FNDC') >= 0)).toBe(false);
  const status = async (files: Record<string, unknown>) => (await loadLook(['FNDA'], net(files).fetcher, NOW, null)).funds.FNDA!.status;
  expect(await status({ ...FILES, [`${BASE}meta.json`]: { holdings: null } })).toBe('no-holdings');
  expect(await status({ ...FILES, [`${BASE}holdings/001.json`]: { headers: ['Name', 'Ticker'], rows: [], totalRows: 0 } })).toBe('no-holdings');
  expect(await status(without(`${BASE}meta.json`))).toBe('failed');
});

test('without the hub index the brand comes from the hub list of funds', async () => {
  const etfs = { schemaVersion: 1, criteriaVersion: 1, generatedAt: '2026-12-14', asOf: { feed: '2026-12-14', price: null }, defs: [], stops: [], fields: ['ticker', 'brand'], rows: [['FNDA', 'Fake-One']] };
  const s = await loadLook(['FNDA', 'FNDC'], net({ ...without(INDEX_URL), [ETFS_CRITERIA_URL]: etfs, [BRANDS_URL]: [{ repo: 'Fake-One', slug: 'fake-one' }] }).fetcher, NOW, null);
  expect([s.funds.FNDA!.status, s.funds.FNDC!.status, s.fundTickers]).toEqual(['ok', 'no-brand', ['FNDA']]);
});

test('nothing answers: tried again in 10 minutes, the earlier funds stay, a new one is not called outside the brands', async () => {
  const good = await loadLook(['FNDA'], net(FILES).fetcher, NOW - FEED_GAP_MS, null);
  const s = await loadLook(['FNDA', 'FNDC'], net({}).fetcher, NOW, good);
  expect([s.loadedAt, s.funds.FNDA, s.funds.FNDC!.status, s.sectors]).toEqual([NOW - FEED_GAP_MS + FEED_RETRY_MS, good.funds.FNDA!, 'failed', good.sectors]);
});

test('the cache text gives the same state back; another version is no cache', async () => {
  const s: LookState = await loadLook(['FNDA', 'FNDC'], net(FILES).fetcher, NOW, null);
  expect(lookFromJson(lookToJson(s))).toEqual(s);
  expect(lookFromJson(JSON.stringify({ ...JSON.parse(lookToJson(s)), v: 0 }))).toBeNull();
  expect(lookFromJson('{')).toBeNull();
  expect(lookFromJson(null)).toBeNull();
});

test('a second look within 6 hours asks nothing', async () => {
  const feed = createLookFeed();
  const { asked, fetcher } = net(FILES);
  await feed.ensure(['FNDA'], fetcher, NOW);
  const n = asked.length;
  await feed.ensure(['FNDA'], fetcher, NOW + FEED_GAP_MS - 1);
  expect([n, asked.length]).toEqual([5, 5]);
});
