/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The loader of the candle feeds with a fake fetcher: no network. Made-up brands, tickers and prices
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import type { SymbolCandles } from '../../shared/price-candles';
import { BRANDS_URL, INDEX_URL, feedFromJson, feedToJson, loadFeed, type Fetcher } from './feeds';
import { CANDLES_KIND, STOCKS_CANDLES_URL, withCandles, type CandlesState } from './price-candles';
import { RANGES_KIND } from './price-ranges';

const NOW = Date.UTC(2026, 11, 7, 15);
const entry = (close: number) => ({ asOf: '2026-12-04', close, since: '2020-01-02', D: [null, ['2026-12-03', close, close, close], ['2026-12-04', close, close, close]], W: [null, ['2026-11-24', close * 0.9, close * 1.1, close], ['2026-11-30', close, close, close]], M: [null, null, ['2026-12-01', close, close, close]], Q: [null, null, ['2026-10-01', close, close, close]], Y: [null, null, ['2026-01-01', close, close, close]], ath: [null, [close * 1.2, '2026-02-03']] });
const feed = (candles: Record<string, unknown>) => ({ schemaVersion: 1, generatedAt: '2026-12-05T01:02:03Z', basis: 'Close', timeframes: ['D', 'W', 'M', 'Q', 'Y'], counts: { symbols: Object.keys(candles).length }, candles });
const BRANDS = [{ repo: 'Fake-One', slug: 'fake-one' }, { repo: 'FakeTwo', slug: 'fake-two' }];
const ONE_URL = 'https://daggerok.github.io/Fake-One/api/fake-one/candles.json';
const TWO_URL = 'https://daggerok.github.io/FakeTwo/api/fake-two/candles.json';
const fake = (files: Record<string, unknown>, seen: string[] = []): Fetcher => async (url) => {
  seen.push(url);
  if (!(url in files)) return new Response('Not Found', { status: 404 });
  const body = files[url];
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: 200 });
};

test('candles.json of Stocks and every brand; only held symbols kept; a brand still without the file (404) is quiet', async () => {
  const seen: string[] = [];
  const s = await loadFeed(CANDLES_KIND, ['AAAA', 'EEEE', 'FFFFX'], fake({ [STOCKS_CANDLES_URL]: feed({ AAAA: entry(10), ZZZZ: entry(1) }), [BRANDS_URL]: BRANDS, [ONE_URL]: feed({ EEEE: entry(50) }) }, seen), NOW);
  expect(STOCKS_CANDLES_URL).toBe('https://daggerok.github.io/Stocks/api/stocks/candles.json');
  expect(Object.keys(s.bySource.stocks)).toEqual(['AAAA']);
  expect(Object.keys(s.bySource.etfs)).toEqual(['EEEE']);
  expect(s.bySource.etfs.EEEE!.source).toBe('etfs');
  expect(s.failed).toEqual([TWO_URL]);
  expect(seen.sort()).toEqual([INDEX_URL, BRANDS_URL, ONE_URL, STOCKS_CANDLES_URL, TWO_URL].sort()); // no hub index: every brand
  // a ranges file where candles are asked is no candles file
  const wrong = await loadFeed(CANDLES_KIND, ['AAAA'], fake({ [STOCKS_CANDLES_URL]: { ranges: {} }, [BRANDS_URL]: [] }), NOW);
  expect(wrong.failed).toContain(STOCKS_CANDLES_URL);
});

test('the cache keeps the candles under their own key and reads them back through the feed checks', async () => {
  const s = await loadFeed(CANDLES_KIND, ['AAAA', 'EEEE'], fake({ [STOCKS_CANDLES_URL]: feed({ AAAA: entry(10) }), [BRANDS_URL]: BRANDS, [ONE_URL]: feed({ EEEE: entry(50) }) }), NOW);
  expect(feedFromJson(CANDLES_KIND, feedToJson(CANDLES_KIND, s))).toEqual(s);
  expect(CANDLES_KIND.cacheKey).not.toBe(RANGES_KIND.cacheKey);
  expect(feedFromJson(CANDLES_KIND, 'junk')).toBeNull();
});

test('the positions get their candles: own feeds before Fidelity, a wrong match skipped; the same array when nothing changed', async () => {
  const s: CandlesState = await loadFeed(CANDLES_KIND, ['AAAA', 'EEEE', 'WRNG'], fake({ [STOCKS_CANDLES_URL]: feed({ AAAA: entry(10) }), [BRANDS_URL]: BRANDS, [ONE_URL]: feed({ EEEE: entry(50), WRNG: entry(500) }) }), NOW);
  const fidelity: Record<string, SymbolCandles> = { FFFFX: { ...s.bySource.etfs.EEEE!, close: 20, source: 'fidelity' } };
  const pos = (symbol: string, lastPrice: number, kind: Position['kind'] = 'position'): Position => ({ account: 'A', kind, symbol, description: '', lastPrice, fields: {} });
  const ps = [pos('AAAA', 10.5), pos('EEEE', 49), pos('FFFFX', 21), pos('WRNG', 50), pos('SPAXX', 1, 'core')];
  const out = withCandles(ps, s, fidelity);
  expect(out.map((p) => p.candles?.source ?? null)).toEqual(['stocks', 'etfs', 'fidelity', null, null]);
  expect(withCandles(out, s, fidelity)).toBe(out);
  expect(withCandles(ps, null)).toBe(ps);
});
