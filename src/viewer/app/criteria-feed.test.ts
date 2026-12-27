/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { FILE } from '../../shared/fixtures/criteria';
import { ETFS_CRITERIA_URL, ETFS_PROFILE_URL, STOCKS_CRITERIA_URL, criteriaDue, criteriaFromJson, criteriaToJson, loadCriteria, sourceOf, withBuy } from './criteria-feed';
import { PROFILE_FILE } from '../../shared/fixtures/etf-profile.test.fixture';
import { FEED_GAP_MS, FEED_RETRY_MS } from './feeds';

const json = (body: unknown, ok = true): Response => ({ ok, json: async () => body }) as unknown as Response;
const fetcher = (answers: Record<string, unknown>) => async (url: string): Promise<Response> => (url in answers ? json(answers[url]) : json({}, false));
const pos = (symbol: string): Position => ({ account: 'T0000001', kind: 'position', symbol, description: symbol, quantity: 1, lastPrice: 1, currentValue: 1, fields: {} }) as Position;

test('the two URLs are on the origin of the viewer apps (CSP connect-src self)', () => {
  expect(STOCKS_CRITERIA_URL).toBe('https://daggerok.github.io/Stocks/api/stocks/criteria.json');
  expect(ETFS_CRITERIA_URL).toBe('https://daggerok.github.io/ETFs/api/criteria/etfs.json');
});

test('a load keeps the entries of the held symbols only; a file not published yet (404) reads as empty and is listed as failed', async () => {
  const s = await loadCriteria(['Demo', 'ZZZZ'], fetcher({ [STOCKS_CRITERIA_URL]: FILE }), 1000, null);
  expect(Object.keys(s.stocks!.entries)).toEqual(['Demo']);
  expect(s.etfs).toBeNull();
  expect(s.failed).toEqual([ETFS_CRITERIA_URL, ETFS_PROFILE_URL]);
  expect(s.profile).toBeNull();
  expect(s.loadedAt).toBe(1000);
  // both missing: counts as an old load, tried again in 10 minutes
  const none = await loadCriteria(['Demo'], fetcher({}), 5 * FEED_GAP_MS, null);
  expect(none.loadedAt).toBe(5 * FEED_GAP_MS - FEED_GAP_MS + FEED_RETRY_MS);
  // a later failure keeps the earlier source
  const kept = await loadCriteria(['Demo'], fetcher({}), 2000, s);
  expect(kept.stocks).toBe(s.stocks);
  // a foreign shape is no file
  expect(sourceOf({ schemaVersion: 9 }, ['Demo'])).toBeNull();
});

test('a load is due: never, after 6 hours, after 10 minutes for a symbol bought since', () => {
  const state = { loadedAt: 1000, asked: ['Demo'], failed: [], stocks: null, etfs: null };
  expect(criteriaDue(null, [], 1000)).toBe(true);
  expect(criteriaDue(state, ['Demo'], 1000 + FEED_GAP_MS - 1)).toBe(false);
  expect(criteriaDue(state, ['Demo'], 1000 + FEED_GAP_MS)).toBe(true);
  expect(criteriaDue(state, ['Demo', '1111'], 1000 + FEED_RETRY_MS - 1)).toBe(false);
  expect(criteriaDue(state, ['Demo', '1111'], 1000 + FEED_RETRY_MS)).toBe(true);
});

test('the cache text reads back to the same state and refuses a broken one', async () => {
  const s = await loadCriteria(['Demo', '1111'], fetcher({ [STOCKS_CRITERIA_URL]: FILE }), 1000, null);
  const back = criteriaFromJson(criteriaToJson(s))!;
  expect(back.stocks!.entries['Demo']!.cPe).toBe(-2);
  expect(back.stocks!.defs.map((d) => d.id)).toEqual(['cPe', 'cDivCover']);
  expect(back.stocks!.stops[0]!.id).toBe('stopDemo');
  expect(criteriaFromJson('not json')).toBeNull();
  expect(criteriaFromJson(null)).toBeNull();
});

test('withBuy puts the entry and the texts of the page language on held positions; the same array without a state', async () => {
  const ps = [pos('Demo'), pos('1111'), pos('NONE')];
  expect(withBuy(ps, null, 'en')).toBe(ps);
  const s = await loadCriteria(['Demo', '1111', 'NONE'], fetcher({ [STOCKS_CRITERIA_URL]: FILE }), 1000, null);
  const en = withBuy(ps, s, 'en');
  expect(en[0]!.buy!.flags).toBe('💰 P/E -2');
  expect(en[0]!.buy!.stops).toBe('🪤 Demo stop');
  expect(en[0]!.buy!.source).toBe('stocks');
  expect(withBuy(ps, s, 'ru')[0]!.buy!.stops).toBe('🪤 Демо-стоп');
  expect(en[2]!.buy).toBeUndefined();
});

test('SPY of the ETFs file is read whether held or not and its dividend yield goes on every entry (rule Dividend yield vs SPY)', async () => {
  const etfs = { ...FILE, fields: ['ticker', 'dividendYield'], rows: [['SPY', 1.2], ['DEMOETF', 3]] };
  const s = await loadCriteria(['Demo'], fetcher({ [STOCKS_CRITERIA_URL]: FILE, [ETFS_CRITERIA_URL]: etfs }), 1000, null);
  expect(Object.keys(s.etfs!.entries)).toEqual(['SPY']);
  expect(s.asked).toEqual(['Demo']);
  const out = withBuy([pos('Demo')], s, 'en');
  expect(out[0]!.buy!.spyYield).toBe(1.2);
  const noSpy = await loadCriteria(['Demo'], fetcher({ [STOCKS_CRITERIA_URL]: FILE }), 1000, null);
  expect(withBuy([pos('Demo')], noSpy, 'en')[0]!.buy!.spyYield).toBeUndefined();
  expect(criteriaFromJson(criteriaToJson(s).replace('"v":4', '"v":3'))).toBeNull(); // an older cache has no shareholderYield column: read again
});

test('the badges of the held symbols come from the hub file, survive the cache and go on the positions', async () => {
  const s = await loadCriteria(['DEMO'], fetcher({ [ETFS_PROFILE_URL]: PROFILE_FILE }), 1000, null);
  expect(Object.keys(s.profile!.entries)).toEqual(['DEMO']);
  expect(criteriaFromJson(criteriaToJson(s))!.profile).toEqual(s.profile);
  expect(withBuy([pos('DEMO')], s, 'en')[0]!.etf!.strategy.length).toBe(2);
  expect(withBuy([pos('1111')], s, 'en')[0]!.etf).toBeUndefined();
  // a later failure keeps the badges read before
  expect((await loadCriteria(['DEMO'], fetcher({}), 2000, s)).profile).toBe(s.profile!);
});
