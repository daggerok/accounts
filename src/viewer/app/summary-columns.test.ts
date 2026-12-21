/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { columnEndClass, columnsOf } from './summary-columns';

const ALL = ['balance', 'movers', 'accounts', 'trcheck', 'dividends', 'near52', 'income', 'allocation'];

test('three columns: the cards before Upcoming and Upcoming itself stay in their columns', () => {
  const cols = columnsOf(ALL, 3);
  expect(cols).toEqual([['balance', 'movers'], ['accounts', 'trcheck', 'dividends'], ['near52', 'income', 'allocation']]);
});

test('the place of a card up to Upcoming does not depend on what comes after it', () => {
  const upTo = (ids: string[], n: 1 | 2 | 3) => columnsOf(ids, n).map((c) => c.filter((id) => ALL.indexOf(id) <= ALL.indexOf('dividends'))).filter((c) => c.length);
  for (const n of [2, 3] as const) {
    expect(upTo(ALL.filter((id) => id === 'dividends' || ALL.indexOf(id) < 4 || id === 'income'), n)).toEqual(upTo(ALL, n));
  }
});

test('two columns end after Upcoming, one column never breaks', () => {
  expect(columnsOf(ALL, 2)).toEqual([['balance', 'movers', 'accounts', 'trcheck', 'dividends'], ['near52', 'income', 'allocation']]);
  expect(columnsOf(ALL, 1)).toEqual([ALL]);
});

test('hidden cards (the rest view) leave the same ends', () => {
  expect(columnsOf(['movers', 'dividends', 'near52', 'income'], 3)).toEqual([['movers'], ['dividends'], ['near52', 'income']]);
});

test('only movers and dividends carry a column end class', () => {
  expect(columnEndClass('movers')).toBe('xl:break-after-column');
  expect(columnEndClass('dividends')).toBe('md:break-after-column');
  expect(columnEndClass('income')).toBe('');
});
