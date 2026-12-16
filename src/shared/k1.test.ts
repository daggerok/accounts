/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { isK1, K1_EXTRA, K1_NOT } from './k1';

test('tax form decides before the name', () => {
  expect(isK1('X', ['Demo Fund'], 'K-1')).toBe(true);
  expect(isK1('X', ['Demo Fund'], 'unknown')).toBe(false);
  expect(isK1('X', ['Demo Fund'], '1099')).toBe(false);
  expect(isK1('X', ['Demo Partners LP'], '1099')).toBe(false);
  expect(isK1('X', ['Demo Partners LP'], 'unknown')).toBe(true);
});

test('names that say limited partnership', () => {
  ['Enterprise Products Partners L.P.', 'Energy Transfer LP', 'MPLX LP', 'New England Realty Associates Limited Partnership', 'Kimbell Royalty Partners, LP', 'ENTERPRISE PRODS PARTNERS L P COM UNIT']
    .forEach((n) => expect(isK1('X', [n])).toBe(true));
  ['The Coca-Cola Company', 'Blackstone Inc.', 'Brookfield Asset Management Ltd.', 'ALPHABET INC CAP STK CL A', 'HELP INC COM', 'LPL FINL HLDGS INC COM']
    .forEach((n) => expect(isK1('X', [n])).toBe(false));
  expect(isK1('X', [undefined, ''])).toBe(false);
  expect(isK1('X', [undefined, 'MPLX LP'])).toBe(true);
});

test('the exception lists', () => {
  expect(isK1('KRP', ['Kimbell Royalty Partners, LP'])).toBe(false);
  expect(isK1('UVXY', ['PROSHARES TR II ULTRA VIX SHORT'])).toBe(true);
  expect(isK1('uso', ['UNITED STATES OIL FUND'])).toBe(true);
});

test('every exception carries its proof', () => {
  [...K1_EXTRA, ...K1_NOT].forEach((e) => {
    expect(e.url.startsWith('https://')).toBe(true);
    expect(e.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(e.quote.length).toBeGreaterThanOrEqual(1);
    expect(e.quote.length).toBeLessThanOrEqual(200);
    expect(e.issuer).not.toBe('');
  });
  const all = [...K1_EXTRA, ...K1_NOT].map((e) => e.symbol);
  expect(new Set(all).size).toBe(all.length);
  K1_NOT.forEach((e) => expect(e.quote).toMatch(/1099|K-1 is not/i));
  K1_EXTRA.forEach((e) => expect(e.quote).toMatch(/K-1/i));
});
