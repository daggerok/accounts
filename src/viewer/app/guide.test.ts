/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { matches, queryWords } from './guide';

test('the Guide search: every word typed, in any order and case, inside words too; an empty query shows everything', () => {
  expect(queryWords('  Min.  DRIP ')).toEqual(['min.', 'drip']);
  expect(queryWords('')).toEqual([]);
  const texts = ['Min. DRIP $', 'The fewest dollars to hold so the next dividend buys 0.001 share', undefined];
  expect(matches(queryWords('drip MIN'), texts)).toBe(true);
  expect(matches(queryWords('divid'), texts)).toBe(true);
  expect(matches(queryWords('drip yield'), texts)).toBe(false);
  expect(matches([], texts)).toBe(true);
  expect(matches(queryWords('дивид'), ['Дивиденды и доходность'])).toBe(true);
});
