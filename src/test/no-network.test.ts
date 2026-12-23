/// <reference types="bun" />
/// <reference lib="esnext" />
// The default fetcher of the logos feed never reaches the network in tests (preload src/test/no-network.ts)
import { expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { LOGOS_INDEX_URL, createLogosFeed } from '../viewer/app/ticker-logos';

const blocked = (): string[] => (globalThis as { blockedRequests?: string[] }).blockedRequests ?? [];

async function askedByDefault(): Promise<string[]> {
  const before = blocked().length;
  await createLogosFeed().ensure();
  return blocked().slice(before);
}

test('the logos index is stopped before the network', async () => {
  expect(await askedByDefault()).toEqual([LOGOS_INDEX_URL]);
});

test('also with the happy-dom globals, and after they are gone', async () => {
  GlobalRegistrator.register({ url: 'http://localhost/' });
  try {
    expect(await askedByDefault()).toEqual([LOGOS_INDEX_URL]);
  } finally {
    await GlobalRegistrator.unregister();
  }
  expect(await askedByDefault()).toEqual([LOGOS_INDEX_URL]);
});
