/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { headAlign, rightCols } from './head-align';

test('headAlign: numbers right, one-letter middle, text left', () => {
  expect(headAlign({ right: true })).toBe('right');
  expect(headAlign({ center: true, right: true })).toBe('center');
  expect(headAlign({})).toBe('left');
});

test('rightCols marks only the named columns', () => {
  expect(rightCols<{ key: string; right?: boolean }>(['b'], [{ key: 'a' }, { key: 'b' }])).toEqual([{ key: 'a' }, { key: 'b', right: true }]);
});
