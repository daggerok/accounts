/// <reference types="bun" />
/// <reference lib="esnext" />
// the 401k chart card beside its column of cards (owner 2026-12-05): as tall as the column, at most the window's room,
// at least the card with its usual chart
import { expect, test } from 'bun:test';
import { fitHeight } from './useFill';

test('a column shorter than the window: the card ends where the column ends', () => {
  expect(fitHeight({ column: 1004, room: 1096, least: 430 })).toBe(1004);
});

test('a column taller than the window: the card is the window room high', () => {
  expect(fitHeight({ column: 1092, room: 696, least: 430 })).toBe(696);
});

test('both under the card with its usual chart: the card keeps that height', () => {
  expect(fitHeight({ column: 300, room: 400, least: 430 })).toBe(430);
  expect(fitHeight({ column: 500, room: 400, least: 430 })).toBe(430);
});
