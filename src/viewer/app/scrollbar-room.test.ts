/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { scrollbarRoom } from './scrollbar-room';

test('a classic scrollbar takes its width, an overlay one nothing', () => {
  // a mouse on a Mac: 15 px kept for the bar
  expect(scrollbarRoom(1452, 1437)).toBe(15);
  // a trackpad or a phone: the bar floats over the content
  expect(scrollbarRoom(1452, 1452)).toBe(0);
  // zoomed pages give fractions; a box never reports less inside than outside
  expect(scrollbarRoom(1452.4, 1437)).toBe(15);
  expect(scrollbarRoom(100, 101)).toBe(0);
});
