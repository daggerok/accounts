/// <reference types="bun" />
/// <reference lib="esnext" />
// The annual numbers feed (plan composable-screener, step 4); every symbol and number is made up
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { ANNUAL_GAP_MS, ANNUAL_PARALLEL, annualFromJson, annualToJson, annualToRead, createAnnualFeed, heldStocks, loadAnnual, withAnnual } from './annual-feed';
import { FEED_RETRY_MS } from './feeds';

const BASE = 'https://demo.test/compounders-scores/api/';
const INDEX = { schemaVersion: 1, dataset: 'compounders-scores', generatedAt: '2026-12-01T00:00:00Z', asOf: {}, key: 'ticker', counts: { rows: 0 }, bytes: 0, budget: 0, parts: [], meta: {}, details: { dir: 'tickers', files: 3, bytes: 1 } };
const ticker = (key: string, revenue: number) => ({
  schemaVersion: 1, dataset: 'compounders-scores', detail: 'tickers', key,
  fiscalYears: { fields: ['end', 'sharesDiluted'], rows: [['2025-12-31', 95], ['2024-12-31', 100]] },
  annual: { fields: ['end', 'revenue', 'netIncome', 'fcf', 'debt', 'cash', 'equity', 'operatingIncome', 'taxRate'], rows: [['2025-12-31', revenue, 10, 8, 50, 20, 80, 12, 0.2], ['2024-12-31', revenue - 10, 9, 7, 45, 25, 75, 11, 0.2]] },
});
/** a fetcher over files by address; it counts every ask and the most asks open at once */
function files(answers: Record<string, unknown>) {
  const asked: string[] = [];
  let open = 0;
  let most = 0;
  const fetcher = async (url: string, init?: RequestInit): Promise<Response> => {
    asked.push(`${url} ${init?.cache ?? ''}`);
    open += 1;
    most = Math.max(most, open);
    await new Promise((r) => setTimeout(r, 1));
    open -= 1;
    return url in answers ? new Response(JSON.stringify(answers[url])) : new Response('{}', { status: 404 });
  };
  return { fetcher, asked, most: () => most };
}
const pos = (symbol: string, securityType = 'Equity'): Position => ({ account: 'T0000001', kind: 'position', symbol, description: symbol, quantity: 1, currentValue: 1, securityType, fields: {} }) as Position;

test('only held stocks are read: no fund, no cash line, each symbol once', () => {
  const ps = [pos('DEMB'), pos('DEMA'), pos('DEMA'), pos('FUND', 'Exchange Traded'), { ...pos('CASH'), kind: 'core' } as Position];
  expect(heldStocks(ps)).toEqual(['DEMA', 'DEMB']);
});

test('a read is due: never read, a day old, or a stock bought since (then only that one)', () => {
  const s = { loadedAt: 1000, asked: ['DEMA'] };
  expect(annualToRead(null, ['DEMA'], 1000)).toEqual(['DEMA']);
  expect(annualToRead(s, ['DEMA'], 1000 + ANNUAL_GAP_MS - 1)).toEqual([]);
  expect(annualToRead(s, ['DEMA'], 1000 + ANNUAL_GAP_MS)).toEqual(['DEMA']);
  expect(annualToRead(s, ['DEMA', 'DEMB'], 2000)).toEqual(['DEMB']);
  expect(annualToRead(s, ['DEMA'], 10)).toEqual(['DEMA']); // the clock went back
});

test('a read takes the first spelling that has a file, asks the index once a base, skips the HTTP cache, at most 6 at a time', async () => {
  const symbols = ['DEMA', 'BRK.B', 'NONE', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7'];
  const answers: Record<string, unknown> = { [`${BASE}index.json`]: INDEX, [`${BASE}tickers/DEMA.json`]: ticker('DEMA', 110), [`${BASE}tickers/BRK-B.json`]: ticker('BRK-B', 220) };
  symbols.slice(3).forEach((s) => { answers[`${BASE}tickers/${s}.json`] = ticker(s, 50); });
  const f = files(answers);
  const s = await loadAnnual(symbols, f.fetcher, 5000, null, [BASE]);
  expect(Object.keys(s.entries).sort()).toEqual(['BRK.B', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'DEMA']);
  expect(s.entries['DEMA']!.revenue).toEqual([110, 100]);
  expect(s.entries['DEMA']!.sharesDiluted).toEqual([95, 100]);
  expect(s.entries['BRK.B']!.revenue).toEqual([220, 210]);
  expect(s.asked).toEqual(symbols);
  expect(s.loadedAt).toBe(5000);
  expect(f.asked.filter((a) => a.startsWith(`${BASE}index.json`)).length).toBe(1);
  expect(f.asked.every((a) => a.endsWith(' no-cache'))).toBe(true);
  expect(f.most()).toBeLessThanOrEqual(ANNUAL_PARALLEL);
});

test('a stock bought since is read alone and added; a whole read a day later keeps only the stocks held now', async () => {
  const f = files({ [`${BASE}index.json`]: INDEX, [`${BASE}tickers/DEMA.json`]: ticker('DEMA', 110), [`${BASE}tickers/DEMB.json`]: ticker('DEMB', 60) });
  const first = await loadAnnual(['DEMA'], f.fetcher, 1000, null, [BASE]);
  const added = await loadAnnual(['DEMA', 'DEMB'], f.fetcher, 2000, first, [BASE]);
  expect(Object.keys(added.entries).sort()).toEqual(['DEMA', 'DEMB']);
  expect(added.loadedAt).toBe(1000);
  expect(f.asked.filter((a) => a.includes('tickers/DEMA.json')).length).toBe(1);
  const later = await loadAnnual(['DEMB'], f.fetcher, 1000 + ANNUAL_GAP_MS, added, [BASE]);
  expect(Object.keys(later.entries)).toEqual(['DEMB']);
  expect(later.loadedAt).toBe(1000 + ANNUAL_GAP_MS);
});

test('no index answers (offline): the earlier numbers stay and a whole read is tried again in 10 minutes', async () => {
  const ok = files({ [`${BASE}index.json`]: INDEX, [`${BASE}tickers/DEMA.json`]: ticker('DEMA', 110) });
  const first = await loadAnnual(['DEMA'], ok.fetcher, 1000, null, [BASE]);
  const down = files({});
  const now = 1000 + ANNUAL_GAP_MS;
  const kept = await loadAnnual(['DEMA'], down.fetcher, now, first, [BASE]);
  expect(kept.entries).toBe(first.entries);
  expect(annualToRead(kept, ['DEMA'], now + FEED_RETRY_MS - 1)).toEqual([]);
  expect(annualToRead(kept, ['DEMA'], now + FEED_RETRY_MS)).toEqual(['DEMA']);
  // a stock bought since that cannot be read: nothing changes
  expect(await loadAnnual(['DEMA', 'DEMB'], down.fetcher, 2000, first, [BASE])).toBe(first);
});

test('the cache text reads back to the same state and refuses a broken one or a broken entry', async () => {
  const f = files({ [`${BASE}index.json`]: INDEX, [`${BASE}tickers/DEMA.json`]: ticker('DEMA', 110) });
  const s = await loadAnnual(['DEMA'], f.fetcher, 1000, null, [BASE]);
  expect(annualFromJson(annualToJson(s))).toEqual(s);
  expect(annualFromJson('not json')).toBeNull();
  expect(annualFromJson(null)).toBeNull();
  const bad = annualFromJson(JSON.stringify({ v: 4, loadedAt: 1, asked: ['DEMA'], entries: { DEMA: { end: ['x'], revenue: [1, 2] } } }))!;
  expect(bad.entries).toEqual({});
});

test('the feed reads when due and not again on a second ensure', async () => {
  const f = files({ [`${BASE}index.json`]: INDEX, [`${BASE}tickers/DEMA.json`]: ticker('DEMA', 110) });
  const feed = createAnnualFeed(() => [BASE]);
  await feed.ensure(['DEMA'], f.fetcher, 1000);
  expect(feed.store.get()!.entries['DEMA']!.revenue).toEqual([110, 100]);
  const before = f.asked.length;
  await feed.ensure(['DEMA'], f.fetcher, 2000);
  expect(f.asked.length).toBe(before);
});

test('withAnnual puts the numbers on the held stocks; the same array without a state or a change', async () => {
  const f = files({ [`${BASE}index.json`]: INDEX, [`${BASE}tickers/DEMA.json`]: ticker('DEMA', 110) });
  const s = await loadAnnual(['DEMA'], f.fetcher, 1000, null, [BASE]);
  const ps = [pos('DEMA'), pos('FUND', 'Exchange Traded')];
  expect(withAnnual(ps, null)).toBe(ps);
  const out = withAnnual(ps, s);
  expect(out[0]!.annual!.revenue).toEqual([110, 100]);
  expect(out[1]!.annual).toBeUndefined();
  expect(withAnnual(out, s)).toBe(out);
});
