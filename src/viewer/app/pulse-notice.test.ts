/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { updateWords } from './pulse-notice';

test('the notice says what happened, then the cards one a line, the rest counted', () => {
  expect(updateWords(['Movers', 'Income'])).toEqual([{ key: 'Updated on this page' }, { key: '{card}', params: { card: 'Movers' } }, { key: '{card}', params: { card: 'Income' } }]);
  const many = updateWords(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  expect(many.length).toBe(6); // the notice's line limit
  expect(many[many.length - 1]).toEqual({ key: 'and {n} more', params: { n: 3 } }); // four shown, three more
  expect(updateWords(['a', 'b', 'c', 'd', 'e']).length).toBe(6); // five cards fit with the first line
});
