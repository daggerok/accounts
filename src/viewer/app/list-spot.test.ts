/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { MAX_ROOM, MIN_ROOM, listSpot } from './list-spot';

const view = { width: 1400, height: 900 };

test('the list opens under the button at its left edge', () => {
  expect(listSpot({ anchor: { left: 300, bottom: 200 }, width: 192, view })).toEqual({ left: 300, top: 204, maxHeight: MAX_ROOM });
});

test('near the right edge it moves left to stay 8 px inside; never past the left edge', () => {
  expect(listSpot({ anchor: { left: 1300, bottom: 200 }, width: 192, view }).left).toBe(1400 - 192 - 8);
  expect(listSpot({ anchor: { left: 2, bottom: 200 }, width: 192, view }).left).toBe(8);
  expect(listSpot({ anchor: { left: 100, bottom: 200 }, width: 500, view: { width: 390, height: 844 } }).left).toBe(8);
});

test('low on the page it gets the room left under the button, at least MIN_ROOM', () => {
  expect(listSpot({ anchor: { left: 10, bottom: 700 }, width: 192, view }).maxHeight).toBe(900 - 704 - 8);
  expect(listSpot({ anchor: { left: 10, bottom: 850 }, width: 192, view }).maxHeight).toBe(MIN_ROOM);
});
