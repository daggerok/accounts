/// <reference types="bun" />
// The load of the quality universe: both files, a missing part, a missing first file, the cache
import { expect, test } from 'bun:test';
import { STOCKS_CRITERIA_URL } from './criteria-feed';
import { FEED_GAP_MS } from './feeds';
import { factsOf, loadQuality, qualityFromJson, qualityToJson } from './quality-feed';

const file = { schemaVersion: 1, criteriaVersion: 1, generatedAt: 't', asOf: { feed: 't', price: null }, defs: [], stops: [], fields: ['ticker', 'name', 'sector', 'roic', 'pe'], rows: [['FAKE1', 'Demo One', 'Industrials', 14, 10], ['FAKE2', 'Demo Two', null, null, 20]] };
const index = (parts: unknown[]) => ({ schemaVersion: 1, dataset: 'compounders-scores', generatedAt: '2026-01-01T00:00:00Z', asOf: {}, key: 'ticker', counts: { rows: 2 }, bytes: 1, budget: 1000, meta: {}, parts });
const fields = ['ticker', 'industry', 'fcfNegativeYears5y', 'fcfPayout', 'operatingMargin', 'revenueWorstYear5y', 'grossMarginDrop5y', 'sharesChange1y', 'sharesChange5y', 'dividendCut5y'];
const quality = [['FAKE1', 'Airlines', 0, 20, 16, -2, 0, -1, -3, false], ['FAKE2', null, null, null, null, null, null, null, null, null]];
const BASES = ['https://demo.example/api/'];
const serve = (o: { first?: boolean; part?: boolean }) => (url: string | URL | Request): Promise<Response> => {
  const u = String(url);
  if (u === STOCKS_CRITERIA_URL) return Promise.resolve(o.first === false ? new Response('', { status: 500 }) : new Response(JSON.stringify(file)));
  if (o.part === false) return Promise.resolve(new Response('', { status: 404 }));
  if (u.endsWith('/index.json')) return Promise.resolve(new Response(JSON.stringify(index([{ name: 'quality', fields, rows: 2, shards: 1, files: ['quality.json'], bytes: 1 }]))));
  return Promise.resolve(u.endsWith('/quality.json') ? new Response(JSON.stringify({ dataset: 'compounders-scores', part: 'quality', of: 1, shard: 0, generatedAt: '2026-01-01T00:00:00Z', fields, rows: quality })) : new Response('', { status: 404 }));
};

test('both files make one row a company, only with the fields that are read and have a value', async () => {
  const s = await loadQuality(serve({}), 1000, null, BASES);
  expect(s!.loadedAt).toBe(1000);
  expect(s!.rows.FAKE2).toEqual({ name: 'Demo Two' });
  expect(s!.rows.FAKE1).not.toHaveProperty('pe');
  expect(factsOf(s, 'FAKE1')).toMatchObject({ roic: 14, operatingMargin: 16, excludedBy: 'airlines', fcfPositive5Y: true });
  expect(factsOf(s, 'FAKE1')).toBe(factsOf(s, 'FAKE1')!);
  expect(factsOf(s, 'NOPE')).toBeUndefined();
});

test('without the part the rest stays, its fields are no data or the earlier ones, and it is asked again soon', async () => {
  const bare = await loadQuality(serve({ part: false }), FEED_GAP_MS * 2, null, BASES);
  expect(factsOf(bare, 'FAKE1')).toMatchObject({ roic: 14, operatingMargin: null, fcfPositive5Y: null });
  expect(bare!.loadedAt).toBeLessThan(FEED_GAP_MS * 2);
  const full = await loadQuality(serve({}), 1000, null, BASES);
  expect(factsOf(await loadQuality(serve({ part: false }), 2000, full, BASES), 'FAKE1')!.operatingMargin).toBe(16);
});

test('without the first file the earlier state stays; nothing before is null', async () => {
  expect(await loadQuality(serve({ first: false }), 1000, null, BASES)).toBeNull();
  const full = await loadQuality(serve({}), 1000, null, BASES);
  expect((await loadQuality(serve({ first: false }), 2000, full, BASES))!.rows).toBe(full!.rows);
});

test('the cache gives back what was kept, another version or a broken text nothing', async () => {
  const full = await loadQuality(serve({}), 1000, null, BASES);
  expect(qualityFromJson(qualityToJson(full!))).toEqual(full!);
  expect(qualityFromJson(JSON.stringify({ v: 0, loadedAt: 1, rows: {} }))).toBeNull();
  expect(qualityFromJson('nope')).toBeNull();
});
