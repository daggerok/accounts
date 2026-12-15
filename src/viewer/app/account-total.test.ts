/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { totalPlaces } from './account-total';

// totalPlaces(accountTotalAtBottom, accounts, filtered, grandTotalPosition)
test('default, one account: total in the header, no bottom row, no grand total (either position)', () => {
  expect(totalPlaces(false, 1, false, 'bottom')).toEqual({ header: true, bottom: false, grand: null });
  expect(totalPlaces(false, 1, false, 'top')).toEqual({ header: true, bottom: false, grand: null });
});

test('default, two accounts: headers carry totals, grand total at the bottom or at the top', () => {
  expect(totalPlaces(false, 2, false, 'bottom')).toEqual({ header: true, bottom: false, grand: 'bottom' });
  expect(totalPlaces(false, 2, false, 'top')).toEqual({ header: true, bottom: false, grand: 'top' });
});

test('account total at the bottom, two accounts: Account total rows, grand total at either end', () => {
  expect(totalPlaces(true, 2, false, 'bottom')).toEqual({ header: false, bottom: true, grand: 'bottom' });
  expect(totalPlaces(true, 2, false, 'top')).toEqual({ header: false, bottom: true, grand: 'top' });
});

test('account total at the bottom, one account: one Account total row, no grand total', () => {
  expect(totalPlaces(true, 1, false, 'bottom')).toEqual({ header: false, bottom: true, grand: null });
  expect(totalPlaces(true, 1, false, 'top')).toEqual({ header: false, bottom: true, grand: null });
});

test('the grand total position defaults to the bottom', () => {
  expect(totalPlaces(false, 3, false).grand).toBe('bottom');
});

test('a filter on: no totals anywhere, with any setting', () => {
  for (const atBottom of [false, true]) for (const g of ['bottom', 'top'] as const) expect(totalPlaces(atBottom, 3, true, g)).toEqual({ header: false, bottom: false, grand: null });
});
