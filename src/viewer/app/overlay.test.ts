/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { panelRoom, pressCloses } from './overlay';

test('the panel reaches down to the footer strip, at least the gutter above the window edge, never below the least', () => {
  // under a 90 px navbar in a 900 px window with a 24 px footer strip
  expect(panelRoom(90, 900, 24)).toBe(786);
  // no footer (or a thinner one): the bottom gutter stays
  expect(panelRoom(90, 900, 0)).toBe(794);
  expect(panelRoom(90.6, 900.2, 10)).toBe(793);
  // a short window or a panel pushed low still gets room for a few lines
  expect(panelRoom(700, 800, 24)).toBe(160);
});

test('only a press on the page under the panel closes it', () => {
  expect(pressCloses({ panel: false, page: true })).toBe(true);
  expect(pressCloses({ panel: true, page: false })).toBe(false);
  // the navbar and a window above are neither the panel nor the page
  expect(pressCloses({ panel: false, page: false })).toBe(false);
});
