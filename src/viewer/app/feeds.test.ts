/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The hub index in the feed loader (owner 2026-12-08 PERF4): only the brand files of the held symbols are read, every brand
// without a fresh index. A fake fetcher counts the requests; made-up brands, tickers and prices, no network
import { expect, test } from 'bun:test';
import { RANGE_WINDOWS } from '../../shared/price-ranges';
import { BRANDS_URL, INDEX_MAX_AGE_MS, INDEX_URL, feedFromJson, feedLog, feedToJson, indexedBrands, loadFeed, parseFeedIndex, type Fetcher } from './feeds';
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
const HELD = ['AAAA', 'BRK/B', 'EEEE', 'FFFFX', 'GGGG'];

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

test('a missing, unreadable or 2 days old index reads every brand, as before; the same entries come out', async () => {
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
  // a stale ETF entry of an earlier load is not kept when the index says no brand holds the symbol any more
  const prev = await loadFeed(RANGES_KIND, ['AAAA', 'EEEE'], fake(files(undefined)), NOW - 7 * 60 * 60 * 1000);
  expect(Object.keys(prev.bySource.etfs)).toEqual(['EEEE']);
  const moved = index(NOW, { sources: {} });
  const seen2: string[] = [];
  const s = await loadFeed(RANGES_KIND, ['AAAA', 'EEEE'], fake(files(moved), seen2), NOW, prev);
  expect(seen2.sort()).toEqual([INDEX_URL, STOCKS_RANGES_URL].sort());
  expect(s.bySource.etfs).toEqual({});
  expect(s.loadedAt).toBe(NOW);
  expect(s.read).toEqual({ files: 1, of: 30, index: ISO(NOW) });
});

test('the ranges and the candles loading together read the index once', async () => {
  const seen: string[] = [];
  const table = files(index(NOW));
  table[STOCKS_CANDLES_URL] = { schemaVersion: 1, candles: {} };
  const fetcher = fake(table, seen);
  await Promise.all([loadFeed(RANGES_KIND, HELD, fetcher, NOW), loadFeed(CANDLES_KIND, HELD, fetcher, NOW + 1000)]);
  expect(seen.filter((u) => u === INDEX_URL).length).toBe(1);
  expect(seen.filter((u) => u.endsWith('/candles.json')).sort()).toEqual([STOCKS_CANDLES_URL, url('03', 'candles.json'), url('05', 'candles.json'), url('07', 'candles.json'), url('12', 'candles.json')].sort());
  // 10 minutes later it is read again
  await loadFeed(RANGES_KIND, HELD, fetcher, NOW + 10 * 60 * 1000);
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
