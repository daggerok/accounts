/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { SCREEN_KEYWORDS, firstHit, matchesQuery, pickerStep, plainHint, searchItem, wordsOf } from './screen-search';
import { READY_SCREENS } from './screens';

test('wordsOf: lower case words, K-1 and P/E as one word, ё as е', () => {
  expect(wordsOf('K-1, Forward P/E 10%+')).toEqual(['k1', 'forward', 'pe', '10%']);
  expect(wordsOf('Партнёрство')).toEqual(['партнерство']);
});

test('matchesQuery: every word starts a word of the text, case ignored, an empty query keeps all', () => {
  const text = 'No Dividends Trap highest rate first';
  expect(matchesQuery(text, '')).toBe(true);
  expect(matchesQuery(text, '  ')).toBe(true);
  expect(matchesQuery(text, 'DIVIDENDS rate')).toBe(true);
  expect(matchesQuery(text, 'compounders')).toBe(false);
  expect(matchesQuery('Operating margin', 'pe')).toBe(false); // not the middle of a word
  expect(matchesQuery('Forward P/E', 'p/e')).toBe(true);
  expect(matchesQuery('Forward P/E', 'pe')).toBe(true);
});

test('firstHit: a name before an explanation, nothing without a query or a match', () => {
  const items = [{ id: 'a', name: 'High ROIC', text: 'High ROIC debt' }, { id: 'b', name: 'Low debt', text: 'Low debt' }];
  expect(firstHit(items, 'debt')).toBe('b');
  expect(firstHit(items, 'roic debt')).toBe('a');
  expect(firstHit(items, '')).toBeNull();
  expect(firstHit(items, 'zzz')).toBeNull();
});

test('plainHint: the name in front of the explanation goes, any other start stays', () => {
  expect(plainHint('Interest coverage', 'Interest coverage (Bahnsen): EBIT covers the interest at least 5 times')).toBe('EBIT covers the interest at least 5 times');
  expect(plainHint('FCF margin 10%+', 'FCF margin: free cash flow over revenue')).toBe('Free cash flow over revenue');
  expect(plainHint('Quality score 2+', 'Quality score from -3 to 3: below 0 as many')).toBe('Quality score from -3 to 3: below 0 as many');
  expect(plainHint('Kill-Switch Filter (Hide Bad)', 'Hide Bad: hides a company')).toBe('Hides a company');
  expect(plainHint('Mine', 'Your screen')).toBe('Your screen');
});

test('pickerStep: down to the last, up to the field, no step out of an empty list or on another key', () => {
  expect([pickerStep(3, -1, 'ArrowDown'), pickerStep(3, 0, 'ArrowDown'), pickerStep(3, 2, 'ArrowDown')]).toEqual([0, 1, 2]);
  expect([pickerStep(3, 2, 'ArrowUp'), pickerStep(3, 0, 'ArrowUp'), pickerStep(3, -1, 'ArrowUp')]).toEqual([1, 'field', null]);
  expect([pickerStep(0, -1, 'ArrowDown'), pickerStep(3, 1, 'x')]).toEqual([null, null]);
});

test('the ready screens are found by a keyword, a group, a group with a word; every keyword belongs to a screen', () => {
  const all = READY_SCREENS();
  const found = (query: string) => all.filter((s) => matchesQuery(searchItem(s, '').text, query)).map((s) => s.id);
  Object.keys(SCREEN_KEYWORDS).forEach((id) => expect(all.map((s) => s.id)).toContain(id));
  expect(found('выкуп')).toEqual(['q-share-count-change', 'b-buyback', 'b-shyield']);
  expect(found('hamlin')).toEqual(all.filter((s) => s.group === 'hamlin').map((s) => s.id));
  expect(found('hamlin').length).toBe(7);
  expect(found('bahnsen coverage')).toEqual(['b-coverage']);
});
