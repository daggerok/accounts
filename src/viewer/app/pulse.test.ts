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

test('the key rounds numbers to cents, so float noise never glows', () => {
  expect(pulseKey(1.0000001, 'x')).toBe(pulseKey(1, 'x'));
  expect(pulseKey(1.01)).not.toBe(pulseKey(1.02));
});
