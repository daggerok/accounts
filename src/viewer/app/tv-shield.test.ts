/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { shieldRearm, shieldUp, shieldWheel } from './tv-shield';

test('a raised shield sends a wheel down to the page and eats a wheel up; a lowered one lets TradingView zoom', () => {
  expect(shieldWheel(true, 30)).toBe('page');
  expect(shieldWheel(true, -30)).toBe('stop');
  expect(shieldWheel(true, 0)).toBe('stop');
  expect(shieldWheel(false, 30)).toBe('pass');
  expect(shieldWheel(false, -30)).toBe('pass');
});

test('the shield stands only while switched on and not taken down by a click', () => {
  expect(shieldUp(true, true)).toBe(true);
  expect(shieldUp(true, false)).toBe(false);
  expect(shieldUp(false, true)).toBe(false);
  expect(shieldUp(false, false)).toBe(false);
});

test('the shield goes up again only for a pointer outside its chart', () => {
  const rect = { left: 100, top: 50, right: 500, bottom: 350 };
  expect(shieldRearm(rect, 300, 200)).toBe(false);
  // the chart's own ⤢ in its top right corner stays inside
  expect(shieldRearm(rect, 490, 60)).toBe(false);
  expect(shieldRearm(rect, 100, 50)).toBe(false);
  expect(shieldRearm(rect, 99, 200)).toBe(true);
  expect(shieldRearm(rect, 300, 351)).toBe(true);
  expect(shieldRearm(rect, 501, 200)).toBe(true);
  expect(shieldRearm(rect, 300, 49)).toBe(true);
});
