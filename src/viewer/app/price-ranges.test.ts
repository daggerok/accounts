/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The loader of the price range feeds with a fake fetcher: no network. Made-up brands, tickers and prices
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { RANGE_WINDOWS, type SymbolRanges } from '../../shared/price-ranges';
import { BRANDS_URL, INDEX_URL, FEED_GAP_MS, FEED_RETRY_MS, feedDue, feedFromJson, feedToJson, feedUrls, loadFeed, parseBrands, type Fetcher } from './feeds';
import { RANGES_FILE, RANGES_KIND, STOCKS_RANGES_URL, feedEnd, withRanges, type RangesState } from './price-ranges';
import { rangeTitle } from '../ui/RangeHints';
import { lang, loadRu } from './i18n';

const NOW = Date.UTC(2026, 11, 6, 12);
const nine = (x: number) => RANGE_WINDOWS.map(() => x);
const entry = (close: number) => ({ asOf: '2026-12-04', close, since: '2012-05-18', low: nine(close * 0.9), high: nine(close * 1.1) });
const feed = (ranges: Record<string, unknown>) => ({ schemaVersion: 1, generatedAt: '2026-12-05T01:02:03Z', basis: 'Close', windows: RANGE_WINDOWS, counts: { symbols: Object.keys(ranges).length }, ranges });
const BRANDS = [{ repo: 'Fake-One', brand: 'Fake One', slug: 'fake-one' }, { repo: 'FakeTwo', brand: 'Fake Two', slug: 'fake-two' }];
const ONE_URL = 'https://daggerok.github.io/Fake-One/api/fake-one/ranges.json';
const TWO_URL = 'https://daggerok.github.io/FakeTwo/api/fake-two/ranges.json';

/** a fetcher answering from a table of URL -> JSON (a string is sent as it is: broken JSON); anything else is a 404 */
const fake = (files: Record<string, unknown>, seen: string[] = []): Fetcher => async (url) => {
  seen.push(url);
  if (!(url in files)) return new Response('Not Found', { status: 404 });
  const body = files[url];
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: 200 });
};

test('the files: Stocks first, then one per brand of the hub', () => {
  expect(feedUrls(parseBrands(BRANDS), RANGES_FILE)).toEqual([
    { url: 'https://daggerok.github.io/Stocks/api/stocks/ranges.json', source: 'stocks' },
    { url: ONE_URL, source: 'etfs' },
    { url: TWO_URL, source: 'etfs' },
  ]);
  expect(STOCKS_RANGES_URL).toBe('https://daggerok.github.io/Stocks/api/stocks/ranges.json');
  expect(BRANDS_URL).toBe('https://daggerok.github.io/ETFs/brands.json');
  // a foreign or unsafe name is no brand
  expect(parseBrands([{ repo: '../x', slug: 'y' }, { repo: 'A' }, null, 5])).toEqual([]);
  expect(parseBrands({ repo: 'A', slug: 'a' })).toEqual([]);
});

test('only the held symbols are kept, under any spelling; a 404 of a brand is quiet; Stocks and the brands go apart', async () => {
  const seen: string[] = [];
  const s = await loadFeed(RANGES_KIND, ['AAAA', 'BRK/B', 'EEEE', 'FFFFX'], fake({
    [STOCKS_RANGES_URL]: feed({ AAAA: entry(10), 'BRK-B': entry(400), ZZZZ: entry(1) }),
    [BRANDS_URL]: BRANDS,
    [ONE_URL]: feed({ EEEE: entry(50), YYYY: entry(5) }),
  }, seen), NOW);
  expect(Object.keys(s.bySource.stocks).sort()).toEqual(['AAAA', 'BRK-B']);
  expect(Object.keys(s.bySource.etfs)).toEqual(['EEEE']);
  expect(s.bySource.etfs.EEEE!.source).toBe('etfs');
  expect(s.failed).toEqual([TWO_URL]);
  expect(s.loadedAt).toBe(NOW);
  expect(s.brands).toEqual([{ repo: 'Fake-One', slug: 'fake-one' }, { repo: 'FakeTwo', slug: 'fake-two' }]);
  expect(seen.sort()).toEqual([INDEX_URL, BRANDS_URL, ONE_URL, STOCKS_RANGES_URL, TWO_URL].sort()); // no hub index: every brand
});

test('a broken file keeps the others', async () => {
  const s = await loadFeed(RANGES_KIND, ['AAAA', 'EEEE'], fake({ [STOCKS_RANGES_URL]: '{"windows": [', [BRANDS_URL]: BRANDS, [ONE_URL]: feed({ EEEE: entry(50) }), [TWO_URL]: { not: 'a feed' } }), NOW);
  expect(s.bySource.stocks).toEqual({});
  expect(Object.keys(s.bySource.etfs)).toEqual(['EEEE']);
  expect(s.failed.sort()).toEqual([STOCKS_RANGES_URL, TWO_URL].sort());
});

test('a failed brands.json falls back to the brands of the cached state; nothing at all answering is tried again in 10 minutes', async () => {
  const prev = await loadFeed(RANGES_KIND, ['AAAA', 'EEEE'], fake({ [STOCKS_RANGES_URL]: feed({ AAAA: entry(10) }), [BRANDS_URL]: BRANDS, [ONE_URL]: feed({ EEEE: entry(50) }) }), NOW);
  const seen: string[] = [];
  const s = await loadFeed(RANGES_KIND, ['AAAA', 'EEEE'], fake({ [STOCKS_RANGES_URL]: feed({ AAAA: entry(11) }), [ONE_URL]: feed({ EEEE: entry(51) }) }, seen), NOW + FEED_GAP_MS, prev);
  expect(seen).toContain(ONE_URL);
  expect(s.failed).toContain(BRANDS_URL);
  expect(s.bySource.etfs.EEEE!.close).toBe(51);
  // offline: the earlier entries stay, the next try is 10 minutes away, not 6 hours
  const off = await loadFeed(RANGES_KIND, ['AAAA', 'EEEE'], async () => { throw new Error('offline'); }, NOW + 2 * FEED_GAP_MS, s);
  expect(off.bySource.stocks.AAAA!.close).toBe(11);
  expect(off.bySource.etfs.EEEE!.close).toBe(51);
  expect(feedDue(off, ['AAAA', 'EEEE'], NOW + 2 * FEED_GAP_MS)).toBe(false);
  expect(feedDue(off, ['AAAA', 'EEEE'], NOW + 2 * FEED_GAP_MS + FEED_RETRY_MS)).toBe(true);
});

test('a load is due when never loaded, 6 hours old, or 10 minutes old with a symbol bought since', () => {
  const s: RangesState = { bySource: { stocks: {}, etfs: {} }, loadedAt: NOW, failed: [], brands: [], asked: ['AAAA', 'FFFFX'] };
  expect(feedDue(null, ['AAAA'], NOW)).toBe(true);
  expect(feedDue(s, ['AAAA'], NOW + FEED_GAP_MS - 1)).toBe(false);
  expect(feedDue(s, ['AAAA'], NOW + FEED_GAP_MS)).toBe(true);
  // a fund no feed lists (FFFFX) was looked for already: not asked again every 10 minutes
  expect(feedDue(s, ['AAAA', 'FFFFX'], NOW + FEED_RETRY_MS)).toBe(false);
  expect(feedDue(s, ['AAAA', 'NEWW'], NOW + FEED_RETRY_MS - 1)).toBe(false);
  expect(feedDue(s, ['AAAA', 'NEWW'], NOW + FEED_RETRY_MS)).toBe(true);
  expect(feedDue(s, ['AAAA'], NOW - 1)).toBe(true); // the clock went back
});

test('the cache keeps the state and reads it back through the feed checks', async () => {
  const s = await loadFeed(RANGES_KIND, ['AAAA', 'EEEE'], fake({ [STOCKS_RANGES_URL]: feed({ AAAA: entry(10) }), [BRANDS_URL]: BRANDS, [ONE_URL]: feed({ EEEE: entry(50) }) }), NOW);
  expect(feedFromJson(RANGES_KIND, feedToJson(RANGES_KIND, s))).toEqual(s);
  expect(feedFromJson(RANGES_KIND, null)).toBeNull();
  expect(feedFromJson(RANGES_KIND, '{"v":2}')).toBeNull();
  expect(feedFromJson(RANGES_KIND, 'junk')).toBeNull();
});

test('the positions get their ranges: own feeds before Fidelity, a wrong match skipped; the same array when nothing changed', () => {
  const r = (close: number, source: SymbolRanges['source']): SymbolRanges => ({ ...entry(close), source });
  const state: RangesState = { bySource: { stocks: { AAAA: r(10, 'stocks') }, etfs: { EEEE: r(50, 'etfs'), WRNG: r(500, 'etfs') } }, loadedAt: NOW, failed: [], brands: [], asked: [] };
  const fidelity = { FFFFX: r(20, 'fidelity'), EEEE: r(50, 'fidelity') };
  const pos = (symbol: string, lastPrice: number, kind: Position['kind'] = 'position'): Position => ({ account: 'A', kind, symbol, description: '', lastPrice, fields: {} });
  const ps = [pos('AAAA', 10.5), pos('EEEE', 49), pos('FFFFX', 21), pos('WRNG', 50), pos('SPAXX', 1, 'core')];
  const out = withRanges(ps, state, fidelity, '2026-12-07');
  expect(out.map((p) => p.ranges?.source ?? null)).toEqual(['stocks', 'etfs', 'fidelity', null, null]);
  expect(withRanges(out, state, fidelity, '2026-12-07')).toBe(out);
  expect(withRanges(ps, null, undefined, '2026-12-07')).toBe(ps);
  // the feeds lost a symbol: its ranges go
  const gone = withRanges(out, { ...state, bySource: { stocks: {}, etfs: state.bySource.etfs } }, fidelity, '2026-12-07');
  expect(gone[0]!.ranges).toBeUndefined();
  expect('ranges' in gone[0]!).toBe(false);
  // review FIN9: AAAA split 2:1 overnight, Fidelity's last price and previous close are 5.25, the feed still says 10
  const split = withRanges([{ ...pos('AAAA', 5.25), lastPriceChange: 0 }], state, fidelity, '2026-12-07');
  expect(split[0]!.ranges).toBeUndefined();
  // a -9% day keeps it: last price 9.10, change -0.90, previous close 10
  expect(withRanges([{ ...pos('AAAA', 9.1), lastPriceChange: -0.9 }], state, fidelity, '2026-12-07')[0]!.ranges!.source).toBe('stocks');
});

// review FIN5: every feed of a symbol late -> no ranges, and the tooltip says where the newest one ends
test('a symbol whose every feed is late gets no ranges and the day its newest feed ends, in the tooltip in both languages', async () => {
  const r = (close: number, source: SymbolRanges['source'], asOf: string): SymbolRanges => ({ ...entry(close), asOf, source });
  // 2026-12-10 (Thu): the session date is 12-10, a feed of 12-09 is fresh, one of 12-04 or 12-03 is late
  const state: RangesState = { bySource: { stocks: { AAAA: r(10, 'stocks', '2026-12-03'), BBBB: r(10, 'stocks', '2026-12-03') }, etfs: { AAAA: r(10, 'etfs', '2026-12-04'), WRNG: r(500, 'etfs', '2026-12-04') } }, loadedAt: NOW, failed: [], brands: [], asked: [] };
  const fidelity = { BBBB: r(10, 'fidelity', '2026-12-09') };
  const pos = (symbol: string, lastPrice: number): Position => ({ account: 'A', kind: 'position', symbol, description: '', lastPrice, fields: {} });
  const ps = [pos('AAAA', 10), pos('BBBB', 10), pos('WRNG', 50), pos('NONE', 5)];
  const out = withRanges(ps, state, fidelity, '2026-12-10');
  // AAAA: both feeds late, the newer one ends 12-04; BBBB: the fresh Fidelity history wins; WRNG: the price guard drops
  // the only entry, so no end either; NONE: listed nowhere
  expect(out.map((p) => [p.ranges?.source ?? null, p.rangesEnd ?? null])).toEqual([[null, '2026-12-04'], ['fidelity', null], [null, null], [null, null]]);
  expect(withRanges(out, state, fidelity, '2026-12-10')).toBe(out);
  expect(feedEnd('AAAA', 10, [state.bySource.stocks, state.bySource.etfs, fidelity])).toBe('2026-12-04');
  // the feed caught up: the end goes, the ranges come
  const caught = withRanges(out, { ...state, bySource: { ...state.bySource, etfs: { AAAA: r(10, 'etfs', '2026-12-10') } } }, fidelity, '2026-12-10');
  expect(caught[0]!.ranges?.source).toBe('etfs');
  expect('rangesEnd' in caught[0]!).toBe(false);
  // the tooltip
  expect(rangeTitle(out[0]!, '1Y')).toBe('the feed ends Dec-04-2026: its closing prices are late, so no range is shown');
  expect(rangeTitle(out[3]!, '1Y')).toBe('no price history for this symbol yet');
  // the Russian lines are a chunk of their own: this file must not count on another test file having loaded them
  await loadRu();
  lang.set('ru');
  try {
    expect(rangeTitle(out[0]!, '1Y')).toContain('данные заканчиваются');
    expect(rangeTitle(out[0]!, '1Y')).toContain('поэтому диапазон не показан');
  } finally { lang.set('en'); }
});
