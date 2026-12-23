/// <reference types="bun" />
/// <reference lib="esnext" />
// Ticker logos (plan ticker-logos): the index of the Stocks feed, made-up tickers only
import { expect, test } from 'bun:test';
import { FEED_RETRY_MS, type Fetcher } from './feeds';
import { LOGOS_GAP_MS, LOGO_MIN_SIDE_SMALL, LOGOS_CREDITS_URL, LOGOS_INDEX_URL, loadLogos, logoBox, logoEm, logoOf, logoUrl, logosDue, logosFromJson, logosToJson, parseLogos, type Logo, type LogosState } from './ticker-logos';

const file = {
  schemaVersion: 1, generatedAt: '2026-12-23T04:00:00Z', fields: ['ticker', 'file', 'width', 'height'],
  rows: [['DEMO', 'DEMO.png', 120, 40], ['AAAA', 'AAAA.jpg', 120, 120], ['BAD', '../x.png', 120, 120], ['ZZZZ', 'ZZZZ.svg', 10, 10], ['NOPE', 'NOPE.png', 0, 10]],
};
const answer = (body: unknown, ok = true): Fetcher => async () => ({ ok, json: async () => body }) as Response;

test('the addresses of the index and of a logo', () => {
  expect(LOGOS_CREDITS_URL).toBe('https://daggerok.github.io/Stocks/api/stocks/logos/credits.html');
  expect(LOGOS_INDEX_URL).toBe('https://daggerok.github.io/Stocks/api/stocks/logos/index.json');
  expect(logoUrl('BRK-B.png')).toBe('https://daggerok.github.io/Stocks/api/stocks/logos/BRK-B.png');
});

test('the index is read by column name and keeps only good rows', () => {
  const parsed = parseLogos(file)!;
  expect(Object.keys(parsed.logos).sort()).toEqual(['AAAA', 'DEMO']);
  expect(parsed.logos.DEMO).toEqual({ file: 'DEMO.png', width: 120, height: 40 });
  expect(parsed.generatedAt).toBe('2026-12-23T04:00:00Z');
  const reordered = { ...file, fields: ['file', 'ticker', 'height', 'width'], rows: file.rows.map(([t, f, w, h]) => [f, t, h, w]) };
  expect(parseLogos(reordered)).toEqual(parsed);
  expect(parseLogos({ ...file, schemaVersion: 2 })).toBeNull();
  expect(parseLogos({ ...file, rows: 'x' })).toBeNull();
  expect(parseLogos(null)).toBeNull();
});

test('the drawn box fits 48 x 20 and drops unreadable shapes', () => {
  expect(logoBox(120, 120)).toEqual({ width: 20, height: 20 });
  expect(logoBox(120, 40)).toEqual({ width: 48, height: 16 });
  expect(logoBox(120, 24)).toEqual({ width: 48, height: 10 });
  expect(logoBox(120, 15)).toBeNull();
  expect(logoBox(60, 120)).toEqual({ width: 10, height: 20 });
  expect(logoBox(16, 16)).toEqual({ width: 16, height: 16 });
  expect(logoBox(10, 120)).toBeNull();
  expect(logoBox(0, 5)).toBeNull();
});

test('a symbol is looked up under the spelling of the Stocks feed', () => {
  const x: Logo = { file: 'BRK-B.png', width: 1, height: 1 };
  const y: Logo = { file: 'DEMO.png', width: 1, height: 1 };
  const state: LogosState = { loadedAt: 0, generatedAt: '', logos: { 'BRK-B': x, DEMO: y } };
  expect(logoOf(state, 'BRK.B')).toBe(x);
  expect(logoOf(state, 'BRKB')).toBe(x);
  expect(logoOf(state, 'DEMO')).toBe(y);
  expect(logoOf(state, 'NONE')).toBeNull();
  expect(logoOf(state, 'SPAXX**')).toBeNull();
  expect(logoOf(state, '')).toBeNull();
  expect(logoOf(null, 'DEMO')).toBeNull();
});

test('the index is read at most once a day', () => {
  const now = 10 * LOGOS_GAP_MS;
  expect(logosDue(null, now)).toBe(true);
  expect(logosDue({ loadedAt: now - 23 * 60 * 60 * 1000 }, now)).toBe(false);
  expect(logosDue({ loadedAt: now - 24 * 60 * 60 * 1000 }, now)).toBe(true);
  expect(logosDue({ loadedAt: now + 1 }, now)).toBe(true);
});

test('a failed read keeps the earlier logos and is asked again in 10 minutes', async () => {
  const good = await loadLogos(answer(file), 1000, null);
  expect(good.loadedAt).toBe(1000);
  expect(Object.keys(good.logos)).toHaveLength(2);
  const failed = await loadLogos(answer({}, false), 2000, good);
  expect(failed.logos).toEqual(good.logos);
  expect(failed.loadedAt).toBe(2000 - LOGOS_GAP_MS + FEED_RETRY_MS);
  const none = await loadLogos(answer({}, false), 2000, null);
  expect(none.logos).toEqual({});
  expect(none.generatedAt).toBe('');
});

test('the cache is read back through the same checks', async () => {
  const s = await loadLogos(answer(file), 1000, null);
  expect(logosFromJson(logosToJson(s))).toEqual(s);
  expect(logosFromJson('{"v":0}')).toBeNull();
  expect(logosFromJson('x')).toBeNull();
  const bad = { ...s, logos: { ...s.logos, BAD: { file: '../x.png', width: 1, height: 1 } } };
  expect(logosFromJson(logosToJson(bad))!.logos).toEqual(s.logos);
});

test('beside small text a thin logo is left out', () => {
  expect(logoBox(120, 20)).toEqual({ width: 48, height: 8 });
  expect(logoBox(120, 20, LOGO_MIN_SIDE_SMALL)).toBeNull();
  expect(logoBox(120, 40, LOGO_MIN_SIDE_SMALL)).toEqual({ width: 48, height: 16 });
});

test('the drawn size is in the em of the text: the box at 14 px', () => {
  expect(logoEm({ width: 48, height: 20 })).toEqual({ width: '3.429em', height: '1.429em' });
  expect(logoEm({ width: 14, height: 7 })).toEqual({ width: '1em', height: '0.5em' });
});
