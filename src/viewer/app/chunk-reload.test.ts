/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { CHUNK_RELOAD_GAP_MS, shouldReload } from './chunk-reload';

test('a failed chunk load reloads the page once, a second failure within a minute does not', () => {
  const now = 1_000_000_000;
  expect(shouldReload(null, now)).toBe(true); // never reloaded
  expect(shouldReload(Number.NaN, now)).toBe(true); // a broken mark
  expect(shouldReload(now - 5_000, now)).toBe(false); // just reloaded: a real failure
  expect(shouldReload(now - CHUNK_RELOAD_GAP_MS, now)).toBe(false);
  expect(shouldReload(now - CHUNK_RELOAD_GAP_MS - 1, now)).toBe(true); // a later deploy
});
