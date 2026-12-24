/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { loadRating, ratingFromJson, ratingToJson } from './rating-feed';
import { STOCKS_CRITERIA_URL } from './criteria-feed';
import { FEED_GAP_MS, FEED_RETRY_MS } from './feeds';

// made-up criteria file of two Demo payers and one non-payer (FAKE3); the compounders bases are empty, so only the first file is read
const file = { schemaVersion: 1, criteriaVersion: 1, generatedAt: 't', asOf: { feed: 't', price: null }, defs: [], stops: [], fields: ['ticker', 'name', 'sector', 'pe', 'dividendYield'], rows: [['FAKE1', 'Demo One', 'Tech', 10, 3], ['FAKE2', 'Demo Two', 'Energy', 20, 2], ['FAKE3', 'Demo Three', 'Other', 5, 0]] };
const ok = (url: string | URL | Request): Promise<Response> => Promise.resolve(String(url) === STOCKS_CRITERIA_URL ? new Response(JSON.stringify(file)) : new Response('', { status: 404 }));

test('loadRating reads every payer of the file, not only held ones; a non-payer is left out', async () => {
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

test('a copy kept before the payers rule loses its non-payers on the way back', () => {
  const stocks = [3, 0].map((y, n) => ({ ticker: `FAKE${n}`, name: 'Demo', sector: 'Demo', values: { dividendYield: y } }));
  expect(ratingFromJson(ratingToJson({ loadedAt: 1, stocks }))?.stocks.map((x) => x.ticker)).toEqual(['FAKE0']);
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

test('compounders-scores does not answer: its earlier fields stay, the criteria are new, both are asked again in 10 minutes', async () => {
  const BASE = 'https://demo.test/api/';
  const serve = (pe: number, roce: number | null) => (url: string | URL | Request): Promise<Response> => {
    const u = String(url);
    if (u === STOCKS_CRITERIA_URL) return Promise.resolve(new Response(JSON.stringify({ ...file, rows: [['FAKE1', 'Demo One', 'Tech', pe, 3], ['FAKE3', 'Demo Three', 'Tech', 9, 2]] })));
    if (roce === null) return Promise.resolve(new Response('', { status: 503 }));
    const head = { dataset: 'compounders-scores', generatedAt: '2026-01-01T00:00:00Z' };
    const part = { name: 'values', fields: ['ticker', 'roce'], rows: 1, shards: 1, files: ['values.json'], bytes: 1 };
    if (u.endsWith('/index.json')) return Promise.resolve(new Response(JSON.stringify({ ...head, schemaVersion: 1, asOf: {}, key: 'ticker', counts: { rows: 1 }, bytes: 1, budget: 1000, meta: {}, parts: [part] })));
    return Promise.resolve(new Response(JSON.stringify({ ...head, part: 'values', of: 1, shard: 0, fields: part.fields, rows: [['FAKE1', roce]] })));
  };
  const good = await loadRating(serve(10, 25), 1000, null, [BASE]);
  expect(good?.loadedAt).toBe(1000);
  const later = 1000 + FEED_GAP_MS;
  const half = await loadRating(serve(12, null), later, good, [BASE]);
  expect(half?.stocks[0]?.values).toMatchObject({ pe: 12, roce: 25 });
  expect(half?.stocks[1]?.values.roce).toBeNull(); // a stock the earlier copy did not have
  expect(half!.loadedAt + FEED_GAP_MS).toBe(later + FEED_RETRY_MS); // due in 10 minutes
  const again = await loadRating(serve(12, null), later + FEED_RETRY_MS, half, [BASE]);
  expect(again?.stocks[0]?.values.roce).toBe(25);
  const back = await loadRating(serve(13, 30), later + 2 * FEED_RETRY_MS, again, [BASE]);
  expect(back?.stocks[0]?.values).toMatchObject({ pe: 13, roce: 30 });
  expect(back?.loadedAt).toBe(later + 2 * FEED_RETRY_MS);
  // nothing before: the criteria alone, but not for 6 hours
  expect((await loadRating(serve(10, null), later, null, [BASE]))!.loadedAt).toBeLessThan(later);
});
