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
