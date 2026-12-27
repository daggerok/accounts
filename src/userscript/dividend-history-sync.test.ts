/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { readDividendHistory, type DividendDeps } from './dividend-history-sync';
import { pageGet, pagePost } from './history-sync';
import { DIVIDEND_HISTORY_URL, DIVIDEND_TOKEN_URL } from '../shared/dividend-history';

const now = new Date('2026-12-27T17:00:00Z');
const want = (n: number) => Array.from({ length: n }, (_, i) => ({ symbol: `DM${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`, posted: [] }));
const good = (symbol: string) => ({ dividends: [{ symbol, paysDividends: true, history: [{ amt: '1.00', pmtDate: 'Dec-04-2026', exDate: 'Nov-24-2026', typeDes: 'Regular' }] }] });
function deps(answer: (symbol: string) => unknown, token: unknown = { csrfToken: 'demo-token', other: 1 }) {
  const asked: string[] = [];
  let gets = 0;
  const d: DividendDeps = {
    get: async (url) => { expect(url).toBe(DIVIDEND_TOKEN_URL); gets += 1; if (token instanceof Error) throw token; return token; },
    post: async (url, body, headers) => {
      expect(url).toBe(DIVIDEND_HISTORY_URL);
      expect(headers).toEqual({ 'x-csrf-token': 'demo-token' });
      const { symbol } = body as { symbol: string };
      asked.push(symbol);
      const a = answer(symbol);
      if (a instanceof Error) throw a;
      return a;
    },
    wait: async () => undefined,
  };
  return { d, asked, gets: () => gets };
}

test('one token and one request a symbol, 40 a run, the rest at the next run, then nothing until the week is over', async () => {
  const x = deps(good);
  const first = await readDividendHistory(null, want(45), x.d, now);
  expect([x.asked.length, x.gets(), first.read, first.left]).toEqual([40, 1, 40, 5]);
  const second = await readDividendHistory(first.store, want(45), x.d, now);
  expect([x.asked.length, x.gets(), second.left]).toEqual([45, 2, 0]);
  expect(new Set(x.asked).size).toBe(45);
  expect(JSON.stringify(second.store)).not.toContain('demo-token');
});

test('a 403 ends the run and the day, what was read stays', async () => {
  const x = deps((s) => (s === 'DMAC' ? new Error('dividend-history 403') : good(s)));
  const run = await readDividendHistory(null, want(5), x.d, now);
  expect(x.asked).toEqual(['DMAA', 'DMAB', 'DMAC']);
  expect(run.store.stopped).toBe('2026-12-27');
  expect(Object.keys(run.store.symbols)).toEqual(['DMAA', 'DMAB']);
  expect(run.problems).toEqual([{ id: 'dividend-history-shape', level: 'error', problem: 'dividend-history 403' }]);
});

test('a failed symbol is remembered and passed over, three in a row end the run', async () => {
  const one = deps((s) => (s === 'DMAA' ? { changed: true } : good(s)));
  const run = await readDividendHistory(null, want(3), one.d, now);
  expect(run.read).toBe(2);
  expect(run.store.read.DMAA).toBeUndefined();
  expect(run.store.tried.DMAA).toBe('2026-12-27');
  expect(run.store.stopped).toBeUndefined();
  const all = deps(() => new Error('dividend-history 500'));
  const bad = await readDividendHistory(null, want(9), all.d, now);
  expect(all.asked.length).toBe(3);
  expect([bad.store.stopped, bad.problems.length]).toEqual(['2026-12-27', 1]);
});

test('no token: no request at all, the day is given up, a problem of the token check', async () => {
  for (const token of [{}, new Error('tokens 500')]) {
    const x = deps(good, token);
    const run = await readDividendHistory(null, want(3), x.d, now);
    expect(x.asked).toEqual([]);
    expect(run.store.stopped).toBe('2026-12-27');
    expect(run.problems[0]!.id).toBe('dividend-history-token');
  }
});

test('only the token address may be asked by GET, only the token header added to the POST', async () => {
  await expect(pageGet('/prgw/digital/research/api/other')).rejects.toThrow('not allowed');
  await expect(pagePost(DIVIDEND_HISTORY_URL, {}, { authorization: 'x' })).rejects.toThrow('header not allowed: authorization');
  const real = globalThis.fetch;
  const calls: Array<{ url: string; init: RequestInit }> = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response('{"csrfToken":"t"}'); }) as unknown as typeof fetch;
  try {
    expect(await pageGet(DIVIDEND_TOKEN_URL)).toEqual({ csrfToken: 't' });
    await pagePost(DIVIDEND_HISTORY_URL, { symbol: 'DEMO' }, { 'x-csrf-token': 't' });
  } finally { globalThis.fetch = real; }
  expect(calls[0]!.init.method).toBeUndefined();
  expect(calls[1]!.init.body).toBe('{"symbol":"DEMO"}');
  expect((calls[1]!.init.headers as Record<string, string>)['x-csrf-token']).toBe('t');
});
