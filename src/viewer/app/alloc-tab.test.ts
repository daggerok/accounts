/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { asAllocTabs, pickTab } from './alloc-tab';

test('pickTab keeps a saved tab that exists, else the first', () => {
  expect(pickTab(['sector', 'type'], 'type')).toBe('type');
  expect(pickTab(['sector', 'type'], 'tax')).toBe('sector');
  expect(pickTab(['sector', 'type'], undefined)).toBe('sector');
});

test('two cards with different tab sets read their own saved tab', () => {
  const saved = { a: 'tax', b: 'type' };
  expect(pickTab(['sector', 'type', 'tax'], saved.a)).toBe('tax');
  expect(pickTab(['sector', 'type'], saved.a)).toBe('sector');
});

test('asAllocTabs drops what is not a map of text', () => {
  expect(asAllocTabs({ a: 'type', b: 1 })).toEqual({ a: 'type' });
  expect(asAllocTabs([1])).toEqual({});
  expect(asAllocTabs(null)).toEqual({});
});
