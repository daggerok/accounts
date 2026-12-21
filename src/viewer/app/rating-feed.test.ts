/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { loadRating, ratingFromJson, ratingToJson } from './rating-feed';
import { STOCKS_CRITERIA_URL } from './criteria-feed';

// made-up criteria file of two Demo stocks; the compounders bases are empty, so only the first file is read
const file = { schemaVersion: 1, criteriaVersion: 1, generatedAt: 't', asOf: { feed: 't', price: null }, defs: [], stops: [], fields: ['ticker', 'name', 'sector', 'pe'], rows: [['FAKE1', 'Demo One', 'Tech', 10], ['FAKE2', 'Demo Two', 'Tech', 30]] };
const ok = (url: string | URL | Request): Promise<Response> => Promise.resolve(String(url) === STOCKS_CRITERIA_URL ? new Response(JSON.stringify(file)) : new Response('', { status: 404 }));

test('loadRating reads every stock of the file, not only held ones', async () => {
  const s = await loadRating(ok, 1000, null, []);
  expect(s?.stocks.map((x) => x.ticker)).toEqual(['FAKE1', 'FAKE2']);
  expect(s?.stocks[0]?.values.pe).toBe(10);
  expect(s?.loadedAt).toBe(1000);
});

test('a file that does not answer keeps the earlier state and asks again soon; nothing before is null', async () => {
  const down = (): Promise<Response> => Promise.resolve(new Response('', { status: 500 }));
  expect(await loadRating(down, 1000, null, [])).toBeNull();
  const prev = await loadRating(ok, 1000, null, []);
  const again = await loadRating(down, 2000, prev, []);
  expect(again?.stocks.length).toBe(2);
  expect(again!.loadedAt).toBeLessThan(2000);
});

test('the cache round trip keeps the stocks and drops another version', async () => {
  const s = await loadRating(ok, 1000, null, []);
  expect(ratingFromJson(ratingToJson(s!))?.stocks.length).toBe(2);
  expect(ratingFromJson(JSON.stringify({ v: 0, loadedAt: 1, stocks: [] }))).toBeNull();
  expect(ratingFromJson('nope')).toBeNull();
});

test('the rating part is read with the values part and joined by ticker; an index without it still gives the rest', async () => {
  const idx = (parts: unknown[]) => ({ schemaVersion: 1, dataset: 'compounders-scores', generatedAt: '2026-01-01T00:00:00Z', asOf: {}, key: 'ticker', counts: { rows: 2 }, bytes: 1, budget: 1000, meta: {}, parts });
  const part = (name: string, fields: string[], rows: unknown[][]) => ({ name, fields, rows: rows.length, shards: 1, files: [`${name}.json`], bytes: 1, _rows: rows });
  const values = part('values', ['ticker', 'roce'], [['FAKE1', 25], ['FAKE2', null]]);
  const rating = part('rating', ['ticker', 'epsGrowthTtm'], [['FAKE1', 12], ['FAKE2', null]]);
  const serve = (parts: ReturnType<typeof part>[]) => (url: string | URL | Request): Promise<Response> => {
    const u = String(url);
    if (u === STOCKS_CRITERIA_URL) return Promise.resolve(new Response(JSON.stringify(file)));
    if (u.endsWith('/index.json')) return Promise.resolve(new Response(JSON.stringify(idx(parts.map(({ _rows, ...p }) => p)))));
    const p = parts.find((x) => u.endsWith(`/${x.name}.json`));
    return Promise.resolve(p ? new Response(JSON.stringify({ dataset: 'compounders-scores', part: p.name, of: 1, shard: 0, generatedAt: '2026-01-01T00:00:00Z', fields: p.fields, rows: p._rows })) : new Response('', { status: 404 }));
  };
  const both = await loadRating(serve([values, rating]), 1000, null, ['https://demo.test/api/']);
  expect(both?.stocks[0]?.values.roce).toBe(25);
  expect(both?.stocks[0]?.values.epsGrowthTtm).toBe(12);
  expect(both?.stocks[1]?.values.epsGrowthTtm).toBeNull();
  const old = await loadRating(serve([values]), 1000, null, ['https://demo.test/api/']);
  expect(old?.stocks[0]?.values.roce).toBe(25);
  expect(old?.stocks[0]?.values.epsGrowthTtm).toBeNull();
});
