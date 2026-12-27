/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The cached copies that decide which parts there are are shown together, so an opened address is not drawn in steps; a
// copy that is missing or broken does not hold the others back, and the big ones do not hold the first draw
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { afterAll, beforeAll, expect, mock, test } from 'bun:test';

// a fresh copy of the module (other test files already loaded the shared one with the real cache)
const FRESH: string = './data?restore';
const waiting = new Map<string, (json: string | null) => void>();
// the mock stays for the test files that run after this one: outside this test every read answers at once
let held = true;
mock.module('./cache', () => ({ cacheGet: async (key: string) => (held ? new Promise<string | null>((resolve) => { waiting.set(key, resolve); }) : null), cacheSet: async () => {} }));

beforeAll(() => GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' }));
afterAll(() => { held = false; return GlobalRegistrator.unregister(); });

test('nothing is shown until the last of them is read, then all at once, without the broken one and before the big ones', async () => {
  const { adpHistory, cacheRestored, closes, dataset, realized, startData, transactions } = (await import(FRESH)) as typeof import('./data');
  startData();
  const at = '2026-11-25T10:00:00Z';
  waiting.get('adp')!(JSON.stringify({ version: 1, at, through: '2026-11-24', rows: [] }));
  waiting.get('dataset')!(JSON.stringify({ version: 1, builtAt: at, asOf: null, accounts: [], positions: [], warnings: [] }));
  await Bun.sleep(5);
  expect([dataset.get().ds, adpHistory.get()]).toEqual([null, null]);
  waiting.get('workforce')!(null);
  waiting.get('realized')!('{broken');
  await Bun.sleep(5);
  expect(dataset.get().ds?.builtAt).toBe(at);
  expect(adpHistory.get()?.at).toBe(at);
  expect(realized.get()).toBeNull();
  // the transactions and the closes come on their own
  expect([transactions.get(), closes.get()]).toEqual([null, null]);
  waiting.get('transactions')!(JSON.stringify({ version: 1, at, synced: {}, rows: [] }));
  waiting.get('closes')!(JSON.stringify({ version: 1, at, symbols: {}, asked: {} }));
  waiting.get('dividendHistory')!(null);
  await cacheRestored();
  expect([transactions.get()?.at, closes.get()?.at]).toEqual([at, at]);
});
