/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { isOneOf, oneOf } from './one-of';

const PAGES = ['summary', 'positions', 'activity'] as const;

test('oneOf keeps a known word and falls back for anything else', () => {
  expect(oneOf(PAGES, 'positions', 'summary')).toBe('positions');
  expect(oneOf(PAGES, 'nope', 'activity')).toBe('activity');
  expect(oneOf(PAGES, undefined, 'summary')).toBe('summary');
  expect(oneOf(PAGES, null, 'summary')).toBe('summary');
  expect(oneOf(PAGES, 3, 'summary')).toBe('summary');
  expect(oneOf(PAGES, ['summary'], 'activity')).toBe('activity');
});

test('oneOf: the prefs.ts accountSort and derive-style shapes, where the saved value is any JSON', () => {
  const SORTS = ['mine', 'value', 'beta'] as const;
  expect(oneOf(SORTS, String('beta'), 'mine')).toBe('beta');
  expect(oneOf(SORTS, String(undefined), 'mine')).toBe('mine'); // the text "undefined" is not a sort
  expect(oneOf([] as readonly string[], 'a', 'z')).toBe('z');
});

test('isOneOf is a type guard with strict equality', () => {
  const v: unknown = 'activity';
  if (isOneOf(PAGES, v)) { const p: 'summary' | 'positions' | 'activity' = v; expect(p).toBe('activity'); } else throw new Error('should be one of');
  expect(isOneOf(PAGES, 'Summary')).toBe(false);
  expect(isOneOf([1 as unknown as string], '1')).toBe(false);
});
