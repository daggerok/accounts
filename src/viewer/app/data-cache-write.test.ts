/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// A copy restored from the cache is not written back to it (review finding PERF5); a sheet load still writes
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { afterAll, beforeAll, expect, mock, test } from 'bun:test';

// a fresh copy of the module (other test files already loaded the shared one with the real cache)
const FRESH: string = './data?cache-write';
const writes: string[] = [];
mock.module('./cache', () => ({ cacheGet: async () => null, cacheSet: async (key: string) => { writes.push(key); } }));

beforeAll(() => GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' }));
afterAll(() => GlobalRegistrator.unregister());

const ds = (builtAt: string) => JSON.stringify({ version: 1, builtAt, asOf: null, accounts: [], positions: [], warnings: [] });

test('restoring from the cache writes nothing back; the sheet writes', async () => {
  const { accept, acceptAdp, acceptTxns, dataset } = (await import(FRESH)) as typeof import('./data');
  accept(ds('2026-11-24T04:38:30Z'), 'cache');
  expect(dataset.get().source).toBe('cache');
  expect(writes).toEqual([]);
  acceptTxns(JSON.stringify({ version: 1, at: '2026-11-25T10:00:00Z', synced: {}, rows: [] }), true);
  acceptAdp(JSON.stringify({ version: 1, at: '2026-11-25T10:00:00Z', through: '2026-11-24', rows: [] }), true);
  expect(writes).toEqual([]);
  accept(ds('2026-11-25T04:00:00Z'), 'sheets');
  acceptTxns({ version: 1, at: '2026-11-26T10:00:00Z', synced: {}, rows: [] });
  expect(writes).toEqual(['dataset', 'transactions']);
});
