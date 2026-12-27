/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { chipOn, toggleChip } from './filter-chips';
import { priceMark } from './price-mark';
import { filterRows, type TypedColumn } from './typed-columns';

const H = { id: 'h', filters: { 'etf:strategy': 'CURRENCY_HEDGED' } };
const I = { id: 'i', filters: { 'etf:strategy': 'INTERNATIONAL_EQUITY' } };
const B = { id: 'b', filters: { 'buy:eVsSpy': '>0', 'buy:eVsQqq': '>0' } };
const D = { id: 'd', filters: { lastPrice: '<50' } };

test('chips add and take their own words, so they narrow together', () => {
  expect(toggleChip({}, H)).toEqual({ 'etf:strategy': 'CURRENCY_HEDGED' });
  const both = toggleChip({ 'etf:strategy': 'CURRENCY_HEDGED' }, I);
  expect(both).toEqual({ 'etf:strategy': 'CURRENCY_HEDGED INTERNATIONAL_EQUITY' });
  expect([chipOn(both, H), chipOn(both, I)]).toEqual([true, true]);
  expect(toggleChip(both, H)).toEqual({ 'etf:strategy': 'INTERNATIONAL_EQUITY' });
  expect(toggleChip({ 'etf:strategy': 'INTERNATIONAL_EQUITY' }, I)).toEqual({});
  expect(toggleChip({ 'etf:strategy': 'OPTIONS_INCOME, SECTOR_SPECIFIC' }, H)).toEqual({ 'etf:strategy': 'CURRENCY_HEDGED' });
  expect(chipOn({ 'etf:strategy': 'CURRENCY_HEDGED, SECTOR_SPECIFIC' }, H)).toBe(false);
  expect(toggleChip({}, B)).toEqual({ 'buy:eVsSpy': '>0', 'buy:eVsQqq': '>0' });
  expect(chipOn({ 'buy:eVsSpy': '>0', 'buy:eVsQqq': '>1' }, B)).toBe(false);
  expect(toggleChip({ lastPrice: '>20' }, D)).toEqual({ lastPrice: '>20 <50' });
  expect(toggleChip({ lastPrice: '>20 <50' }, D)).toEqual({ lastPrice: '>20' });
  expect(chipOn({ 'etf:strategy': 'currency_hedged' }, H)).toBe(true);
  const price: TypedColumn<number> = { key: 'p', text: String, value: (n) => n, type: 'currency' };
  expect(filterRows([10, 30, 60], [price], { p: 'currency' }, { p: '>20 <50' })).toEqual([30]);
});

test('the DRIP price marks: strong under $50, light from $50 to under $90', () => {
  expect([10, 49.99, 50, 89.99, 90, 0, undefined].map(priceMark)).toEqual(['strong', 'strong', 'light', 'light', null, null, null]);
});
