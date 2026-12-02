/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { AWAIT_MS, awaitingNow } from './awaiting';

test('the 👀 waits from the reload\'s sync until a dataset read after it arrives, at most AWAIT_MS', () => {
  const since = Date.parse('2026-12-02T18:00:00Z');
  expect(awaitingNow(null, undefined, since)).toBe(false); // no sync asked (no script)
  expect(awaitingNow(since, undefined, since + 1000)).toBe(true); // nothing shown yet
  expect(awaitingNow(since, '2026-12-02T17:50:00Z', since + 1000)).toBe(true); // the cached copy is older
  expect(awaitingNow(since, '2026-12-02T18:00:20Z', since + 25_000)).toBe(false); // the fresh read came
  expect(awaitingNow(since, 'not a date', since + 1000)).toBe(true);
  expect(awaitingNow(since, '2026-12-02T17:50:00Z', since + AWAIT_MS)).toBe(false); // gave up
});
