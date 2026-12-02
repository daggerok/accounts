/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { pulseKey, shouldPulse } from './pulse';

test('a card glows only when a new data version changed what it shows', () => {
  const a = { key: pulseKey(['KO', 1.234]), version: 'v1' };
  expect(shouldPulse(null, a)).toBe(false); // the first draw
  expect(shouldPulse(a, { key: a.key, version: 'v2' })).toBe(false); // new data, same numbers
  expect(shouldPulse(a, { key: pulseKey(['KO', 1.3]), version: 'v2' })).toBe(true); // new data, new numbers
  expect(shouldPulse(a, { key: pulseKey(['JEPI', 1]), version: 'v1' })).toBe(false); // a filter switched, no new data
});

test('a source that arrives after the page load is not new data', () => {
  // the transactions come from the cache a moment after the positions: 'p1|' -> 'p1|t1'
  expect(shouldPulse({ key: 'no income', version: 'p1|' }, { key: 'income', version: 'p1|t1' })).toBe(false);
  // later a new transactions read: 'p1|t1' -> 'p1|t2'
  expect(shouldPulse({ key: 'income', version: 'p1|t1' }, { key: 'income 2', version: 'p1|t2' })).toBe(true);
  expect(shouldPulse({ key: 'a', version: '' }, { key: 'b', version: 'x' })).toBe(false);
});

test('the key rounds numbers to cents, so float noise never glows', () => {
  expect(pulseKey(1.0000001, 'x')).toBe(pulseKey(1, 'x'));
  expect(pulseKey(1.01)).not.toBe(pulseKey(1.02));
});
