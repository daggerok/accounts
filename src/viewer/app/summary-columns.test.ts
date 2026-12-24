/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { columnCountFor, summaryColumns, TAX_COLUMN_ENDS } from './summary-columns';

const ALL = ['balance', 'movers', 'accounts', 'trcheck', 'dividends', 'near52', 'income', 'allocation'];

test('three columns keep the desktop layout of the owner', () => {
  expect(summaryColumns(ALL, 3)).toEqual([['balance', 'movers'], ['accounts', 'trcheck', 'dividends'], ['near52', 'income', 'allocation']]);
});

test('two columns end after Upcoming, one column holds all in order', () => {
  expect(summaryColumns(ALL, 2)).toEqual([['balance', 'movers', 'accounts', 'trcheck', 'dividends'], ['near52', 'income', 'allocation']]);
  expect(summaryColumns(ALL, 1)).toEqual([ALL]);
});

test('a card keeps its column when another card is hidden or changes (no height is an input)', () => {
  const colOf = (cols: string[][], id: string) => cols.findIndex((c) => c.includes(id));
  for (const n of [2, 3] as const) {
    for (const hide of ALL.filter((id) => id !== 'movers' && id !== 'dividends')) { // both are always shown: they end the columns
      const rest = ALL.filter((id) => id !== hide);
      for (const id of rest) expect(colOf(summaryColumns(rest, n), id)).toBe(colOf(summaryColumns(ALL, n), id));
    }
  }
});

test('the rest view (balance, accounts, TR check, allocation hidden) leaves the same columns', () => {
  expect(summaryColumns(['movers', 'dividends', 'near52', 'income'], 3)).toEqual([['movers'], ['dividends'], ['near52', 'income']]);
});

test('always as many columns as asked, empty ones included', () => {
  expect(summaryColumns([], 3)).toEqual([[], [], []]);
  expect(summaryColumns(['movers'], 3)).toEqual([['movers'], [], []]);
});

test('the column count follows the width', () => {
  expect([500, 767, 768, 1279, 1280, 1900].map(columnCountFor)).toEqual([1, 1, 2, 2, 3, 3]);
});

test('the Taxes cards stand by id: the tax year or a missing pay card moves nothing between columns', () => {
  const ids = ['total', 'added', 'realized', 'income', 'pay', 'room'];
  expect(summaryColumns(ids, 3, TAX_COLUMN_ENDS)).toEqual([['total', 'added'], ['realized', 'income'], ['pay', 'room']]);
  expect(summaryColumns(ids.filter((i) => i !== 'total' && i !== 'pay'), 3, TAX_COLUMN_ENDS)).toEqual([['added'], ['realized', 'income'], ['room']]);
  expect(summaryColumns(ids, 2, TAX_COLUMN_ENDS)).toEqual([['total', 'added', 'realized'], ['income', 'pay', 'room']]);
  expect(summaryColumns(ids, 1, TAX_COLUMN_ENDS)).toEqual([ids]);
  // without the Work leaf there is no pay card: Room comes right after Income
  expect(summaryColumns(ids.filter((i) => i !== 'total' && i !== 'pay'), 2, TAX_COLUMN_ENDS)).toEqual([['added', 'realized'], ['income', 'room']]);
  expect(summaryColumns(ids.filter((i) => i !== 'total' && i !== 'pay'), 1, TAX_COLUMN_ENDS)).toEqual([['added', 'realized', 'income', 'room']]);
});
