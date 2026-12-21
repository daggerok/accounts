/// <reference types="bun" />
/// <reference lib="esnext" />
// the 401k chart card beside its column of cards (owner 2026-12-05): as tall as the column, at most the window's room,
// at least the card with its usual chart
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { cardBottom, fitHeight } from './useFill';

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());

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

// a box that reaches the footer ends above its card's bottom padding and border, so the card ends at the footer and a
// page whose content fits has no scrollbar (owner 2026-12-21)
test('cardBottom: the card padding and border under the box, 0 outside a card', () => {
  const card = document.createElement('section');
  card.style.paddingBottom = '20px';
  card.style.borderBottom = '1px solid #000';
  document.body.appendChild(card);
  expect(cardBottom(card)).toBe(21);
  expect(cardBottom(null)).toBe(0);
  card.remove();
});
