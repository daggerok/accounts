/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { HOUSEHOLD_KEY, household, parseAmount, parseHousehold, saveHousehold } from './tax-household';
import { DEFAULT_HOUSEHOLD } from './taxes';

test('nothing stored or junk: the default household', () => {
  expect(parseHousehold(null)).toEqual(DEFAULT_HOUSEHOLD);
  expect(parseHousehold(undefined)).toEqual(DEFAULT_HOUSEHOLD);
  expect(parseHousehold('')).toEqual(DEFAULT_HOUSEHOLD);
  expect(parseHousehold('{not json')).toEqual(DEFAULT_HOUSEHOLD);
  expect(parseHousehold('[1,2]')).toEqual(DEFAULT_HOUSEHOLD);
  expect(parseHousehold('"text"')).toEqual(DEFAULT_HOUSEHOLD);
});

test('a stored household reads back; filing and state stay the only supported ones', () => {
  const kept = { filing: 'single', state: 'NY', grossWages: 90_000, pretax401k: 5_000.5, otherPretax: 1_200, njDependents: 3, deduction: { kind: 'itemized', amount: 40_000 } };
  expect(parseHousehold(JSON.stringify(kept))).toEqual({ filing: 'mfj', state: 'NJ', grossWages: 90_000, pretax401k: 5_000.5, otherPretax: 1_200, njDependents: 3, deduction: { kind: 'itemized', amount: 40_000 } });
});

test('a field out of range falls back to its own default, the others are kept', () => {
  const h = parseHousehold(JSON.stringify({ grossWages: -1, pretax401k: '5000', otherPretax: 300, njDependents: 2.5, deduction: { kind: 'itemized', amount: -10 } }));
  expect(h).toEqual({ ...DEFAULT_HOUSEHOLD, otherPretax: 300 });
  expect(parseHousehold(JSON.stringify({ njDependents: 21 })).njDependents).toBe(DEFAULT_HOUSEHOLD.njDependents);
  expect(parseHousehold(JSON.stringify({ njDependents: 20 })).njDependents).toBe(20);
  expect(parseHousehold(JSON.stringify({ njDependents: 0 })).njDependents).toBe(0);
  expect(parseHousehold(JSON.stringify({ grossWages: 0 })).grossWages).toBe(0);
  expect(parseHousehold(JSON.stringify({ deduction: { kind: 'itemized' } })).deduction).toEqual({ kind: 'standard' });
  expect(parseHousehold(JSON.stringify({ deduction: { kind: 'itemized', amount: 0 } })).deduction).toEqual({ kind: 'itemized', amount: 0 });
});

test('typed amounts: commas, dollars and spaces are fine, a minus or a word is not', () => {
  expect(parseAmount('125,000')).toBe(125_000);
  expect(parseAmount(' $1 500.50 ')).toBe(1_500.5);
  expect(parseAmount('0')).toBe(0);
  expect(parseAmount('.5')).toBe(0.5);
  expect(parseAmount('12.')).toBe(12);
  expect(parseAmount('')).toBeNull();
  expect(parseAmount('-5')).toBeNull();
  expect(parseAmount('1e5')).toBeNull();
  expect(parseAmount('abc')).toBeNull();
});

test('a change shows at once, is checked and kept under accounts.taxes', () => {
  const kept: Record<string, string> = {};
  const to = { setItem: (k: string, v: string) => { kept[k] = v; } };
  saveHousehold({ grossWages: 100_000, njDependents: 1 }, to);
  expect(household.get()).toEqual({ ...DEFAULT_HOUSEHOLD, grossWages: 100_000, njDependents: 1 });
  expect(JSON.parse(kept[HOUSEHOLD_KEY]!)).toEqual(household.get());
  saveHousehold({ njDependents: 99, deduction: { kind: 'itemized', amount: 35_000 } }, to);
  expect(household.get()).toEqual({ ...DEFAULT_HOUSEHOLD, grossWages: 100_000, njDependents: DEFAULT_HOUSEHOLD.njDependents, deduction: { kind: 'itemized', amount: 35_000 } });
  saveHousehold(DEFAULT_HOUSEHOLD, undefined);
  expect(household.get()).toEqual(DEFAULT_HOUSEHOLD);
});
