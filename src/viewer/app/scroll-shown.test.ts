/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { parseShown, saveShown, scrollShown, shownMs } from './scroll-shown';

test('3 s by default, only the offered choices are read back', () => {
  expect(parseShown(null)).toBe(3);
  expect(parseShown(undefined)).toBe(3);
  expect(parseShown('')).toBe(3);
  expect(parseShown('10')).toBe(10);
  expect(parseShown('1')).toBe(1);
  expect(parseShown('7')).toBe(3);
  expect(parseShown('abc')).toBe(3);
});

test('a choice holds at once and is kept as the number of seconds', () => {
  const kept: Record<string, string> = {};
  saveShown(5, { setItem: (k, v) => { kept[k] = v; } });
  expect(scrollShown.get()).toBe(5);
  expect(shownMs()).toBe(5000);
  expect(kept['accounts.scrollbarSeconds']).toBe('5');
  saveShown(4, { setItem: (k, v) => { kept[k] = v; } });
  expect(scrollShown.get()).toBe(3);
  saveShown(3, undefined);
});
