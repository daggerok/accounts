/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { EMPTY_CHOICE as E } from './choice-filter';
import { MARKET_CAP_RANGES as R, rangeColumns, rangeHint, rangeNumber, rangePicks, rangeText, runText, toggleRange } from './named-ranges';
import { compile } from './typed-columns';

test('rangeNumber picks the largest unit that keeps the number exact', () => {
  expect([200e9, 10e9, 2e9, 300e6, 1.5e9, 2500, 5, 0.5].map(rangeNumber)).toEqual(['200B', '10B', '2B', '300M', '1.5B', '2.5K', '5', '0.5']);
});
test('runText writes one range for a row of neighbours', () => {
  expect([[0, 0], [1, 1], [2, 2], [3, 3], [4, 4]].map(([a, b]) => runText(R, a!, b!))).toEqual(['200B+', '10B..<200B', '2B..<10B', '300M..<2B', '..<300M']);
  expect([[0, 1], [1, 2], [2, 4], [0, 4]].map(([a, b]) => runText(R, a!, b!))).toEqual(['10B+', '2B..<200B', '..<10B', '!?']);
});
test('rangeText joins neighbours and separates the rest by commas, ? last', () => {
  expect(rangeText(R, ['Mid', 'Mega'])).toBe('200B+, 2B..<10B');
  expect(rangeText(R, ['Mega', 'Large'])).toBe('10B+');
  const all = ['Mega', 'Large', 'Mid', 'Small', 'Micro'];
  expect(rangeText(R, all)).toBe('!?');
  expect(rangeText(R, all.concat(E))).toBe('!?, ?');
  expect(rangeText(R, ['Micro', E])).toBe('..<300M, ?');
  expect(rangeText(R, [E])).toBe('?');
  expect(rangeText(R, [])).toBe('');
  expect(rangeText(R, ['Nope'])).toBe('');
});
test('rangePicks reads only a text the list writes', () => {
  expect(rangePicks('200b+ , 2B..<10B', R)).toEqual(['Mega', 'Mid']);
  expect(rangePicks('10B+', R)).toEqual(['Mega', 'Large']);
  expect(rangePicks('!?', R)).toEqual(['Mega', 'Large', 'Mid', 'Small', 'Micro']);
  expect(rangePicks('?', R)).toEqual([E]);
  expect(rangePicks('200B+, ?', R)).toEqual(['Mega', E]);
  for (const t of ['', '>1B', '10B+, 200B+', '2B..<10B, 200B+', '200B+, apple']) expect(rangePicks(t, R)).toEqual([]);
});
test('toggleRange adds, removes and replaces a hand-typed text', () => {
  expect(toggleRange('', R, 'Mid')).toBe('2B..<10B');
  expect(toggleRange('2B..<10B', R, 'Large')).toBe('2B..<200B');
  expect(toggleRange('2B..<200B', R, 'Mid')).toBe('10B..<200B');
  expect(toggleRange('>1B', R, 'Mega')).toBe('200B+');
  expect(toggleRange('200B+', R, E)).toBe('200B+, ?');
  expect(toggleRange('200B+', R, 'Mega')).toBe('');
});
test('rangeHint is the range of a class, none for the empty entry', () => {
  expect(rangeHint(R, 'Large')).toBe('10B..<200B');
  expect(rangeHint(R, E)).toBeUndefined();
});
test('rangeColumns offers ? only when a row has no number, and skips columns without ranges', () => {
  const cols = [{ key: 'cap', value: (r: { cap?: number }) => r.cap, namedRanges: R }, { key: 'x' }];
  expect(rangeColumns(cols, [{ cap: 3e9 }, { cap: undefined }])).toEqual({ cap: { ranges: R, choices: ['Mega', 'Large', 'Mid', 'Small', 'Micro', E] } });
  expect(rangeColumns(cols, [{ cap: 3e9 }]).cap!.choices).toEqual(['Mega', 'Large', 'Mid', 'Small', 'Micro']);
});
test('neighbours share an end, the largest has no max and the smallest no min', () => {
  for (let i = 0; i < 4; i++) expect(R[i]!.min).toBe(R[i + 1]!.max);
  expect(R[0]!.max).toBeUndefined();
  expect(R[4]!.min).toBeUndefined();
});
test('the filter engine keeps the right values for every text the list writes', () => {
  const vals = [100e6, 300e6, 1e9, 2e9, 5e9, 10e9, 50e9, 200e9, 3e12, NaN];
  const keep = (text: string) => { const c = compile(text, 'currency')!; return vals.filter((v) => c.ok && c.test(v, '')); };
  expect(keep('200B+')).toEqual([200e9, 3e12]);
  expect(keep('10B..<200B')).toEqual([10e9, 50e9]);
  expect(keep('2B..<10B')).toEqual([2e9, 5e9]);
  expect(keep('300M..<2B')).toEqual([300e6, 1e9]);
  expect(keep('..<300M')).toEqual([100e6]);
  expect(keep('200B+, 2B..<10B')).toEqual([2e9, 5e9, 200e9, 3e12]);
  expect(keep('200B+, ?')).toEqual([200e9, 3e12, NaN]);
  expect(keep('!?')).toEqual(vals.filter((v) => !Number.isNaN(v)));
});
