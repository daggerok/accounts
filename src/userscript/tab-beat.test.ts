/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { BEAT_KEEP_MS, beatsOf, lastBeat, withBeat, withoutBeat } from './tab-beat';
import { shouldOpenTab } from './adp-sync';

test('one entry per tab: a tab that goes removes only its own, so another live tab still counts', () => {
  const now = 10 * BEAT_KEEP_MS;
  let m = withBeat(null, 'a', now - 30_000);
  m = withBeat(m, 'b', now - 10_000);
  expect(lastBeat(m)).toBe(now - 10_000);
  m = withoutBeat(m, 'b'); // b navigated away or closed
  expect(lastBeat(m)).toBe(now - 30_000);
  // a live tab a is still there: a viewer reload opens nothing (with one shared number this read 0)
  expect(shouldOpenTab({ seen: lastBeat(m), openedAt: 0, now, fresh: 150_000 })).toBe(false);
  expect(shouldOpenTab({ seen: lastBeat(withoutBeat(m, 'a')), openedAt: 0, now, fresh: 150_000 })).toBe(true);
});

test('stale entries go, a number of an older script counts as one tab, junk is nothing', () => {
  const now = 10 * BEAT_KEEP_MS;
  expect(withBeat({ old: now - BEAT_KEEP_MS, x: now + 2 * BEAT_KEEP_MS }, 'a', now)).toEqual({ a: now });
  expect(beatsOf(now - 5)).toEqual({ '?': now - 5 });
  expect(lastBeat(now - 5)).toBe(now - 5);
  expect(withBeat(now - 5, 'a', now)).toEqual({ '?': now - 5, a: now });
  expect(beatsOf('junk')).toEqual({});
  expect(beatsOf({ a: 'x', b: 3 })).toEqual({ b: 3 });
  expect(lastBeat(null)).toBe(0);
});
