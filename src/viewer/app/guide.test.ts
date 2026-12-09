/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { entryKey, fold, guideAsk, guideState, markTarget, matches, openGuide, queryWords } from './guide';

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

test('"yield" and "sec yie" find a column by the words of its explanation, not only its name (owner 2026-12-09)', () => {
  const distRate = ['positions:distRate', 'Dist. rate', "Dist. rate (Fidelity's distribution yield): the latest payment per share times the payments a year", 'Positions: Dividends and yield'];
  const secYield = ['positions:secYield', 'SEC yield', 'SEC yield: the standardized 30-day yield the SEC prescribes for funds', 'Positions: Dividends and yield'];
  const quantity = ['positions:quantity', 'Quantity', 'The shares (or fund units) held in the account', 'Positions: Account specifics'];
  expect([distRate, secYield, quantity].map((x) => matches(queryWords('yield'), x))).toEqual([true, true, false]);
  expect([distRate, secYield, quantity].map((x) => matches(queryWords('sec yie'), x))).toEqual([false, true, false]);
  // by its group too
  expect(matches(queryWords('account specifics'), quantity)).toBe(true);
});

test('fold: lower case, ё is е, so either spelling finds the other', () => {
  expect(fold('ЁЖИК Ёлка')).toBe('ежик елка');
  expect(matches(queryWords('расчёт'), ['Расчет доходности'])).toBe(true);
  expect(matches(queryWords('расчет'), ['Расчёт доходности'])).toBe(true);
});

test('a jump into the Guide: the name the reference shows, the entry of the column; the mark only on an entry in view', () => {
  expect(guideAsk('positions', { key: 'secYield', label: 'SEC yield' })).toEqual({ query: 'SEC yield', target: 'positions:secYield' });
  expect(guideAsk('positions', { key: 'fundamentals', label: 'F', full: 'F (Fundamentals)' })).toEqual({ query: 'F (Fundamentals)', target: 'positions:fundamentals' });
  expect(guideAsk('adpActivity', { key: 'price', label: 'Price' }).target).toBe(entryKey('adpActivity', 'price'));
  expect(markTarget(['positions:distRate', 'positions:secYield'], 'positions:secYield')).toBe('positions:secYield');
  expect(markTarget(['positions:distRate'], 'positions:secYield')).toBeNull();
  expect(markTarget(['positions:distRate'], '')).toBeNull();
});

test('openGuide: 📖 opens it as it was left; a jump sets the search and the entry, again and again', () => {
  guideState.set({ open: false, query: 'drip', target: '', jump: 0 });
  openGuide();
  expect(guideState.get()).toEqual({ open: true, query: 'drip', target: '', jump: 0 });
  openGuide({ query: 'SEC yield', target: 'positions:secYield' });
  openGuide({ query: 'SEC yield', target: 'positions:secYield' });
  expect(guideState.get()).toEqual({ open: true, query: 'SEC yield', target: 'positions:secYield', jump: 2 });
  guideState.set({ open: false, query: '', target: '', jump: 0 });
});
