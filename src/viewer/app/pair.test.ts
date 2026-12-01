/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { asPair, pairKeeps, pairOn, togglePair } from './pair';

test('two pills: each on its own, both on or off is everything', () => {
  expect(togglePair('all', 'qualified', 'qualified', 'ordinary')).toBe('ordinary');
  expect(togglePair('ordinary', 'ordinary', 'qualified', 'ordinary')).toBe('none');
  expect(togglePair('none', 'qualified', 'qualified', 'ordinary')).toBe('qualified');
  expect(togglePair('qualified', 'ordinary', 'qualified', 'ordinary')).toBe('all');
  expect(pairOn('all', 'ordinary')).toBe(true);
  expect(pairOn('none', 'ordinary')).toBe(false);
  expect(asPair('junk', 'qualified', 'ordinary')).toBe('all');
  expect(pairKeeps('qualified', 'qualified')).toBe(true);
  expect(pairKeeps('qualified', 'ordinary')).toBe(false);
  expect(pairKeeps('qualified', null)).toBe(false);
  expect(pairKeeps('none', null)).toBe(true);
});
