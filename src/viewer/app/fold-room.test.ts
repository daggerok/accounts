/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { foldRoom } from './fold-room';
import { divSortSummary } from './dividends';

test('foldRoom: from the chip to the far edge of its box, whole px, never negative', () => {
  const box = { left: 41, right: 349 };
  expect(foldRoom('right', { left: 141, right: 199 }, box)).toBe(208);
  expect(foldRoom('left', { left: 231, right: 349 }, box)).toBe(308);
  expect(foldRoom('right', { left: 141.6, right: 199 }, box)).toBe(207);
  expect(foldRoom('right', { left: 400, right: 420 }, box)).toBe(0);
});

test('divSortSummary: the first chip with its unit and how many follow', () => {
  const names = { size: 'Dividends', frequency: 'Frequency', exDate: 'Ex. date', payDate: 'Payout date' };
  const of = (sorts: Parameters<typeof divSortSummary>[0]) => divSortSummary(sorts, (k) => names[k]);
  expect(of(['payout'])).toEqual({ short: 'Dividends $', full: 'Dividends $' });
  expect(of(['yield'])).toEqual({ short: 'Dividends %', full: 'Dividends %' });
  expect(of(['payDate', 'yield'])).toEqual({ short: 'Payout date +1', full: 'Payout date, Dividends %' });
  expect(of(['payout', 'exDate', 'frequency'])).toEqual({ short: 'Dividends $ +2', full: 'Dividends $, Ex. date, Frequency' });
});
