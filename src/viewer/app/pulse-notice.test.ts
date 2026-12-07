/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { updateWords } from './pulse-notice';

test('the notice is one line: what happened and the cards that glowed (owner 2026-12-07: "more consise and concrete")', () => {
  expect(updateWords(['Movers', 'Income'])).toEqual([{ key: 'Updated on this page: {cards}', params: { cards: 'Movers, Income' } }]);
  // many cards: still one line, every card named
  expect(updateWords(['a', 'b', 'c', 'd', 'e', 'f', 'g'])).toEqual([{ key: 'Updated on this page: {cards}', params: { cards: 'a, b, c, d, e, f, g' } }]);
});
