/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { tapOpens } from './tap-link';

test('a mouse click opens at once, a first tap shows the tooltip and the second opens', () => {
  expect(tapOpens(false, false)).toBe(true);
  expect(tapOpens(true, false)).toBe(false);
  expect(tapOpens(true, true)).toBe(true);
});
