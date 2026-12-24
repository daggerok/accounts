/// <reference types="bun" />
/// <reference lib="esnext" />
// Marks of rejected Google tokens and what the viewer does about them. Made-up times only
import { expect, test } from 'bun:test';
import { REPEAT_MS, parseRejected, rejectedStep, renewNeeded, tellingGetter, withRejected } from './rejected';

const NOW = 1_700_000_000_000;
const HOUR = 3_600_000;

test('a token is marked once, old marks go, at most 10 stay', () => {
  expect(withRejected([], NOW + HOUR, NOW)).toEqual({ marks: [NOW + HOUR], first: true });
  expect(withRejected([NOW + HOUR], NOW + HOUR, NOW)).toEqual({ marks: [NOW + HOUR], first: false });
  expect(withRejected([NOW - 2 * HOUR, NOW + 1], NOW + HOUR, NOW).marks).toEqual([NOW + 1, NOW + HOUR]);
  const many = Array.from({ length: 10 }, (_, i) => NOW + i);
  expect(withRejected(many, NOW + HOUR, NOW).marks).toEqual(many.slice(1).concat([NOW + HOUR]));
});

test('only a list of times reads as marks', () => {
  expect(parseRejected(JSON.stringify([NOW]))).toEqual([NOW]);
  expect(parseRejected('[]')).toEqual([]);
  ['{', '{}', '["t"]', '[null]', JSON.stringify(Array(11).fill(1)), null].forEach((raw) => expect(parseRejected(raw)).toBeNull());
});

test('the viewer renews its rejected token, hands over a newer one, asks for a sign-in after a second rejection', () => {
  const mine = { expiresAt: NOW + HOUR };
  expect(rejectedStep(mine, [], 0, NOW)).toBe('none');
  expect(rejectedStep(null, [NOW], 0, NOW)).toBe('none');
  expect(rejectedStep(mine, [mine.expiresAt], 0, NOW)).toBe('renew');
  // the mark of a token replaced already: no renewal, the script gets the new one
  expect(rejectedStep(mine, [NOW + 5], 0, NOW)).toBe('handOver');
  // renewed a moment ago for the same reason: never Google's window at every click
  expect(rejectedStep(mine, [mine.expiresAt], NOW - 1000, NOW)).toBe('signIn');
  expect(rejectedStep(mine, [mine.expiresAt], NOW - REPEAT_MS, NOW)).toBe('renew');
});

test('a renewal is needed for a rejected token and for one about to run out', () => {
  expect(renewNeeded({ expiresAt: NOW + HOUR }, [], NOW)).toBe(false);
  expect(renewNeeded({ expiresAt: NOW + HOUR }, [NOW + HOUR], NOW)).toBe(true);
  expect(renewNeeded({ expiresAt: NOW + 60_000 }, [], NOW)).toBe(true);
  expect(renewNeeded(null, [NOW], NOW)).toBe(false);
});

test('a renewed token is told, one used again is not', async () => {
  let token = { expiresAt: 1 };
  let told = 0;
  const get = tellingGetter({ get: async (force) => { if (force) token = { expiresAt: token.expiresAt + 1 }; return 'made-up'; }, peek: () => token }, () => { told++; });
  await get(false);
  expect(told).toBe(0);
  await get(true);
  expect(told).toBe(1);
  const failing = tellingGetter({ get: async () => { throw new Error('no'); }, peek: () => token }, () => { told++; });
  await expect(failing(true)).rejects.toThrow('no');
  expect(told).toBe(1);
});
