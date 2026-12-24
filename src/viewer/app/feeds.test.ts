/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The hub index in the feed loader (owner 2026-12-08 PERF4): only the brand files of the held symbols are read, every brand
// without a fresh index. A fake fetcher counts the requests; made-up brands, tickers and prices, no network
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { RANGE_WINDOWS } from '../../shared/price-ranges';
import { BRANDS_URL, FEED_GAP_MS, FEED_RETRY_MS, INDEX_MAX_AGE_MS, INDEX_URL, feedDue, feedFromJson, feedLog, feedToJson, feedless, heldSymbols, indexedBrands, loadFeed, parseFeedIndex, type FeedState, type Fetcher } from './feeds';
import { CANDLES_KIND, STOCKS_CANDLES_URL } from './price-candles';
import { RANGES_KIND, STOCKS_RANGES_URL } from './price-ranges';

const NOW = Date.UTC(2026, 11, 8, 15);
const ISO = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const entry = (close: number) => ({ asOf: '2026-12-07', close, since: '2012-05-18', low: RANGE_WINDOWS.map(() => close * 0.9), high: RANGE_WINDOWS.map(() => close * 1.1) });
const feed = (ranges: Record<string, unknown>) => ({ schemaVersion: 1, generatedAt: '2026-12-08T01:02:03Z', basis: 'Close', windows: RANGE_WINDOWS, counts: { symbols: Object.keys(ranges).length }, ranges });
// 29 brands like the hub: Brand-01 .. Brand-29
const BRANDS = Array.from({ length: 29 }, (_, i) => { const n = String(i + 1).padStart(2, '0'); return { repo: `Brand-${n}`, slug: `brand-${n}` }; });
const url = (n: string, file = 'ranges.json') => `https://daggerok.github.io/Brand-${n}/api/brand-${n}/${file}`;
const index = (asOf: number, extra: Record<string, unknown> = {}) => ({
  schemaVersion: 1, asOf: ISO(asOf), files: ['ranges.json', 'candles.json'],
  brands: Object.fromEntries(BRANDS.map((b) => [b.repo, b.slug])), missing: [], counts: { symbols: 5, brands: 29 },
  sources: { 'BRK-B': ['Brand-05'], EEEE: ['Brand-03'], GGGG: ['Brand-07', 'Brand-12'], HHHH: ['Brand-20'], ZZZZ: ['Brand-29'] },
  ...extra,
});
/** every brand file answers with the held funds it would list; the requests are counted in `seen` */
const files = (idx: unknown): Record<string, unknown> => {
  const out: Record<string, unknown> = { [INDEX_URL]: idx, [BRANDS_URL]: BRANDS, [STOCKS_RANGES_URL]: feed({ AAAA: entry(10) }) };
  BRANDS.forEach((b) => { out[url(b.repo.slice(-2))] = feed({}); });
  out[url('03')] = feed({ EEEE: entry(50) });
  out[url('05')] = feed({ 'BRK-B': entry(400) });
  out[url('07')] = feed({ GGGG: entry(20) });
  out[url('12')] = feed({ GGGG: entry(21) });
  return out;
};
const fake = (table: Record<string, unknown>, seen: string[] = []): Fetcher => async (u) => {
  seen.push(u);
  if (!(u in table)) return new Response('Not Found', { status: 404 });
  const body = table[u];
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: 200 });
};
const HELD = ['AAAA', 'BRK/B', 'EEEE', 'GGGG'];

test('with a fresh index only the brands of the held symbols are read: 31 requests -> held brands + 2', async () => {
  const seen: string[] = [];
  const s = await loadFeed(RANGES_KIND, HELD, fake(files(index(NOW - 60 * 60 * 1000)), seen), NOW);
  expect(seen.sort()).toEqual([INDEX_URL, STOCKS_RANGES_URL, url('03'), url('05'), url('07'), url('12')].sort());
  expect(seen.length).toBe(4 + 2); // four brands hold a held symbol (BRK/B under its spelling BRK-B), plus the index and Stocks
  expect(Object.keys(s.bySource.stocks)).toEqual(['AAAA']);
  expect(Object.keys(s.bySource.etfs).sort()).toEqual(['BRK-B', 'EEEE', 'GGGG']);
  expect(s.bySource.etfs.GGGG!.close).toBe(20); // the first brand of the index order wins, as before
  expect(s.brands).toEqual(BRANDS);
  expect(s.failed).toEqual([]);
  expect(s.loadedAt).toBe(NOW);
  expect(s.read).toEqual({ files: 5, of: 30, index: ISO(NOW - 60 * 60 * 1000) });
  expect(feedLog(RANGES_KIND, s)).toBe(`accounts feeds: ranges.json from 5 of 30 sources (hub index of ${ISO(NOW - 60 * 60 * 1000)})`);
  expect(feedFromJson(RANGES_KIND, feedToJson(RANGES_KIND, s))).toEqual(s);
});

test('a missing, unreadable or 8 days old index reads every brand, as before; the same entries come out', async () => {
  const fresh = await loadFeed(RANGES_KIND, HELD, fake(files(index(NOW))), NOW);
  for (const idx of [undefined, '{"schemaVersion": 1, "asOf"', { not: 'an index' }, index(NOW - INDEX_MAX_AGE_MS - 1), index(NOW, { schemaVersion: 2 })]) {
    const seen: string[] = [];
    const table = files(idx);
    if (idx === undefined) delete table[INDEX_URL];
    const s = await loadFeed(RANGES_KIND, HELD, fake(table, seen), NOW);
    expect(seen.length).toBe(1 + 1 + 1 + 29); // the index tried, brands.json, Stocks, 29 brands
    expect(seen).toContain(BRANDS_URL);
    expect(s.bySource).toEqual(fresh.bySource);
    expect(s.read).toEqual({ files: 30, of: 30, index: null });
    expect(feedLog(RANGES_KIND, s)).toBe('accounts feeds: ranges.json from 30 of 30 sources (no fresh hub index: every brand)');
  }
  // exactly 2 days old is still fresh
  const seen: string[] = [];
  await loadFeed(RANGES_KIND, HELD, fake(files(index(NOW - INDEX_MAX_AGE_MS)), seen), NOW);
  expect(seen.length).toBe(6);
});

test('a brand the hub could not read is read whatever is held; no held symbol in a brand reads only Stocks', async () => {
  const seen: string[] = [];
  await loadFeed(RANGES_KIND, ['AAAA'], fake(files(index(NOW, { missing: ['Brand-09', 'Nobody'] })), seen), NOW);
  expect(seen.sort()).toEqual([INDEX_URL, STOCKS_RANGES_URL, url('09')].sort());
  // a stale ETF entry of an earlier load is not kept when the index says no brand holds the symbol any more (EEEE is not held now)
  const prev = await loadFeed(RANGES_KIND, ['AAAA', 'EEEE'], fake(files(undefined)), NOW - 7 * 60 * 60 * 1000);
  expect(Object.keys(prev.bySource.etfs)).toEqual(['EEEE']);
  const moved = index(NOW, { sources: {} });
  const seen2: string[] = [];
  const s = await loadFeed(RANGES_KIND, ['AAAA'], fake(files(moved), seen2), NOW, prev);
  expect(seen2.sort()).toEqual([INDEX_URL, STOCKS_RANGES_URL].sort());
  expect(s.bySource.etfs).toEqual({});
  expect(s.loadedAt).toBe(NOW);
  expect(s.read).toEqual({ files: 1, of: 30, index: ISO(NOW) });
});

const pos = (symbol: string, securityType: string): Position => ({ account: 'A1', kind: 'position', symbol, description: symbol, securityType, fields: {} });

test('an index 6 days old is used, 8 days old reads every brand (7 days is the limit)', async () => {
  const DAY = 24 * 60 * 60 * 1000;
  expect(INDEX_MAX_AGE_MS).toBe(7 * DAY);
  const seen: string[] = [];
  await loadFeed(RANGES_KIND, HELD, fake(files(index(NOW - 6 * DAY)), seen), NOW);
  expect(seen.length).toBe(6);
  const seen8: string[] = [];
  const s = await loadFeed(RANGES_KIND, HELD, fake(files(index(NOW - 8 * DAY)), seen8), NOW);
  expect(seen8.length).toBe(1 + 1 + 1 + 29);
  expect(s.read).toEqual({ files: 30, of: 30, index: null });
});

test('a held ETF missing from the index and from Stocks reads every brand, for that load, and says why', async () => {
  const seen: string[] = [];
  // NEWW is a fund a brand added after the index was built: Brand-21 has it, the index does not
  const table = files(index(NOW));
  table[url('21')] = feed({ NEWW: entry(33) });
  const s = await loadFeed(RANGES_KIND, [...HELD, 'NEWW'], fake(table, seen), NOW);
  expect(seen.length).toBe(1 + 1 + 29); // the index, Stocks, every brand once (the four held ones are not read twice)
  expect(new Set(seen).size).toBe(seen.length);
  expect(seen).not.toContain(BRANDS_URL);
  expect(Object.keys(s.bySource.etfs).sort()).toEqual(['BRK-B', 'EEEE', 'GGGG', 'NEWW']);
  expect(s.read).toEqual({ files: 30, of: 30, index: ISO(NOW), gap: 1 });
  expect(feedLog(RANGES_KIND, s)).toBe(`accounts feeds: ranges.json from 30 of 30 sources (hub index of ${ISO(NOW)}; 1 held symbols not in the index, read every brand)`);
  expect(feedFromJson(RANGES_KIND, feedToJson(RANGES_KIND, s))).toEqual(s);
  // the next load, with the index rebuilt, is narrow again
  const seen2: string[] = [];
  await loadFeed(RANGES_KIND, [...HELD, 'NEWW'], fake(table, seen2), NOW + 7 * 60 * 60 * 1000, s);
  expect(seen2.length).toBe(1 + 1 + 29);
  const table2 = files(index(NOW, { sources: { ...index(NOW).sources, NEWW: ['Brand-21'] } }));
  table2[url('21')] = feed({ NEWW: entry(33) });
  const seen3: string[] = [];
  await loadFeed(RANGES_KIND, [...HELD, 'NEWW'], fake(table2, seen3), NOW);
  expect(seen3.length).toBe(1 + 1 + 5);
});

test('a held mutual fund or cash the feeds never cover asks for nothing and causes no extra reads', async () => {
  const ps = [pos('AAAA', 'Equity'), pos('EEEE', 'Exchange Traded'), pos('FFFFX', 'Mutual Fund'), pos('SPAXX**', 'Mutual Fund'), pos('GGGG', 'Exchange Traded')];
  const held = heldSymbols(ps);
  expect(held).toEqual(['AAAA', 'EEEE', 'GGGG']);
  const seen: string[] = [];
  await loadFeed(RANGES_KIND, held, fake(files(index(NOW)), seen), NOW);
  expect(seen.sort()).toEqual([INDEX_URL, STOCKS_RANGES_URL, url('03'), url('07'), url('12')].sort());
});

test('the ranges and the candles loading together read the index once', async () => {
  const seen: string[] = [];
  const table = files(index(NOW));
  table[STOCKS_CANDLES_URL] = { schemaVersion: 1, candles: {} };
  const fetcher = fake(table, seen);
  const brandsHeld = HELD.slice(1); // AAAA is a Stock, and this table's Stocks candles file is empty
  await Promise.all([loadFeed(RANGES_KIND, brandsHeld, fetcher, NOW), loadFeed(CANDLES_KIND, brandsHeld, fetcher, NOW + 1000)]);
  expect(seen.filter((u) => u === INDEX_URL).length).toBe(1);
  expect(seen.filter((u) => u.endsWith('/candles.json')).sort()).toEqual([STOCKS_CANDLES_URL, url('03', 'candles.json'), url('05', 'candles.json'), url('07', 'candles.json'), url('12', 'candles.json')].sort());
  // 10 minutes later it is read again
  await loadFeed(RANGES_KIND, brandsHeld, fetcher, NOW + 10 * 60 * 1000);
  expect(seen.filter((u) => u === INDEX_URL).length).toBe(2);
});

test('the index parser drops what it cannot trust', () => {
  const idx = parseFeedIndex(index(NOW, { brands: { 'Brand-01': 'brand-01', '../x': 'y', 'Brand-02': 5 }, missing: ['Brand-01', 'Brand-02'], sources: { AAAA: ['Brand-01', 'Brand-02'], 'BAD KEY': ['Brand-01'], BBBB: 'Brand-01', CCCC: ['Brand-02'] } }), NOW);
  expect(idx).toEqual({ asOf: ISO(NOW), brands: [{ repo: 'Brand-01', slug: 'brand-01' }], missing: ['Brand-01'], sources: { AAAA: ['Brand-01'] } });
  expect(indexedBrands(idx!, [])).toEqual([{ repo: 'Brand-01', slug: 'brand-01' }]);
  expect(parseFeedIndex(index(NOW, { brands: {} }), NOW)).toBeNull();
  expect(parseFeedIndex(index(NOW, { asOf: 'yesterday' }), NOW)).toBeNull();
  expect(parseFeedIndex(index(NOW, { sources: [] }), NOW)).toBeNull();
  expect(parseFeedIndex(null, NOW)).toBeNull();
});

test('feedless: the held symbols a load looked for and no source has under any spelling, from either kind', () => {
  // made-up symbols (public repo)
  const st = (asked: string[], stocks: string[], etfs: string[]): FeedState<unknown> => ({ bySource: { stocks: Object.fromEntries(stocks.map((s) => [s, {}])), etfs: Object.fromEntries(etfs.map((s) => [s, {}])) }, loadedAt: 1, failed: [], brands: [], asked });
  const held = ['AAAA', 'BBBB', 'CCCB', 'DDDD', 'EEEE'];
  const candles = st(['AAAA', 'BBBB', 'CCCB', 'DDDD'], ['AAAA', 'CCC-B'], ['BBBB']);
  // CCCB is in Stocks as CCC-B; EEEE was not looked for yet, so it is not judged
  expect(feedless(held, [null, candles])).toEqual(['DDDD']);
  // in the candles of a brand but missing from its ranges: still feedless (the script reads both from one history)
  expect(feedless(held, [st(['BBBB'], [], []), candles])).toEqual(['BBBB', 'DDDD']);
  expect(feedless(held, [null, null])).toBeNull();
  expect(feedless([], [candles])).toEqual([]);
});

/** `fake` with some files down: 503, not 404 */
const partly = (table: Record<string, unknown>, down: string[]): Fetcher => async (u, init) => (down.indexOf(u) >= 0 ? new Response('', { status: 503 }) : fake(table)(u, init));

test('one failed file keeps the entries that came from it and is asked again in 10 minutes; the others are new', async () => {
  const T1 = NOW + FEED_GAP_MS;
  const T2 = T1 + FEED_RETRY_MS;
  const first = await loadFeed(RANGES_KIND, HELD, fake(files(index(NOW))), NOW);
  // Brand-03 (EEEE) is down; Brand-05 answers without BRK-B any more; Brand-07 has a new close
  const next = files(index(NOW));
  next[url('05')] = feed({});
  next[url('07')] = feed({ GGGG: entry(22) });
  const cached = feedFromJson(RANGES_KIND, feedToJson(RANGES_KIND, first)); // the origins survive the cache
  const half = await loadFeed(RANGES_KIND, HELD, partly(next, [url('03')]), T1, cached);
  expect(half.failed).toEqual([url('03')]);
  expect(half.bySource.etfs.EEEE!.close).toBe(50);
  expect(half.bySource.etfs.GGGG!.close).toBe(22);
  expect('BRK-B' in half.bySource.etfs).toBe(false); // gone from a file that answered
  expect(feedless(HELD, [half])).toEqual(['BRK/B']);
  expect(feedDue(half, HELD, T2 - 1)).toBe(false);
  expect(feedDue(half, HELD, T2)).toBe(true);
  // down again: still kept; then back: new, and 6 hours to the next load
  const still = await loadFeed(RANGES_KIND, HELD, partly(next, [url('03')]), T2, half);
  expect(still.bySource.etfs.EEEE!.close).toBe(50);
  next[url('03')] = feed({ EEEE: entry(55) });
  const back = await loadFeed(RANGES_KIND, HELD, fake(next), T2 + FEED_RETRY_MS, still);
  expect(back.bySource.etfs.EEEE!.close).toBe(55);
  expect(back.loadedAt).toBe(T2 + FEED_RETRY_MS);
  // the fund leaves the live file: it leaves the state
  next[url('03')] = feed({});
  expect('EEEE' in (await loadFeed(RANGES_KIND, HELD, fake(next), T2 + FEED_GAP_MS * 2, back)).bySource.etfs).toBe(false);
});

test('Stocks alone down keeps its entries and is asked again soon; a cache without origins keeps what no file gave', async () => {
  const first = await loadFeed(RANGES_KIND, HELD, fake(files(index(NOW))), NOW);
  const noStocks = await loadFeed(RANGES_KIND, HELD, partly(files(index(NOW)), [STOCKS_RANGES_URL]), NOW + FEED_GAP_MS, first);
  expect(noStocks.bySource).toEqual(first.bySource);
  expect(noStocks.loadedAt).toBe(NOW + FEED_RETRY_MS);
  const { from: _from, ...old } = first;
  const half = await loadFeed(RANGES_KIND, HELD, partly(files(index(NOW)), [url('03')]), NOW + FEED_GAP_MS, old);
  expect(half.bySource.etfs.EEEE!.close).toBe(50);
});

test('a brand file that is not there (404) is not asked for again before 6 hours, its earlier entries stay', async () => {
  const first = await loadFeed(RANGES_KIND, HELD, fake(files(index(NOW))), NOW);
  const table = files(index(NOW));
  delete table[url('03')];
  const s = await loadFeed(RANGES_KIND, HELD, fake(table), NOW + FEED_GAP_MS, first);
  expect(s.failed).toEqual([url('03')]);
  expect(s.loadedAt).toBe(NOW + FEED_GAP_MS);
  expect(s.bySource.etfs.EEEE!.close).toBe(50);
});
