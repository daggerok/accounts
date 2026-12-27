/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { wordsFit } from './switch-words';

test('words only where "As of", the gap and the switch in words fit the line; nothing measured: letters', () => {
  expect(wordsFit({ line: 324, asOf: 136, gap: 24, words: 160 })).toBe(true);
  expect(wordsFit({ line: 294, asOf: 136, gap: 24, words: 160 })).toBe(false);
  expect(wordsFit({ line: 0, asOf: 0, gap: 24, words: 160 })).toBe(false);
  expect(wordsFit({ line: 324, asOf: 136, gap: 24, words: 0 })).toBe(false);
});
