/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { chipRoom, chipTexts } from './trade-chip';

test('chip texts use the app number format: B +0.5, S -0.2, both when both happened', () => {
  expect(chipTexts({ bought: 0.5, sold: 0, price: 10, last: 'B' })).toEqual(['B +0.5']);
  expect(chipTexts({ bought: 0, sold: 0.2, price: 10, last: 'S' })).toEqual(['S -0.2']);
  expect(chipTexts({ bought: 2, sold: 0.123456, price: 10, last: 'S' })).toEqual(['B +2', 'S -0.123']);
});

test('room: nothing without trades, the widest row decides, two chips need more than one', () => {
  const m = (s: string) => s.length * 8;
  expect(chipRoom([null, null], m)).toBe(0);
  const one = chipRoom([{ bought: 1, sold: 0, price: null, last: 'B' }], m);
  const two = chipRoom([null, { bought: 1, sold: 1, price: null, last: 'S' }], m);
  expect(one).toBeGreaterThan(0);
  expect(two).toBeGreaterThan(one);
});
