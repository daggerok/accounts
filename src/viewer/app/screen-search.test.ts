/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { matchesScreenQuery } from './screen-search';

test('matchesScreenQuery: every word in the name or the hint, case ignored, empty keeps all', () => {
  expect(matchesScreenQuery('No Dividends Trap', 'highest rate first', '')).toBe(true);
  expect(matchesScreenQuery('No Dividends Trap', 'highest rate first', '  ')).toBe(true);
  expect(matchesScreenQuery('No Dividends Trap', 'highest rate first', 'trap')).toBe(true);
  expect(matchesScreenQuery('No Dividends Trap', 'highest rate first', 'DIVIDENDS rate')).toBe(true);
  expect(matchesScreenQuery('No Dividends Trap', 'highest rate first', 'compounders')).toBe(false);
  expect(matchesScreenQuery('K-1 in portfolio', 'candidates to sell', 'trap')).toBe(false);
});
