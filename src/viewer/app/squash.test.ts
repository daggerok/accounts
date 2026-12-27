/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { roomAfterFold, squashAsk, squashed } from './squash';

test('the rows ask to squash on a move down past the first row and to open back at the top', () => {
  expect(squashAsk(30, 0)).toBeNull(); // not far enough
  expect(squashAsk(80, 30)).toBe('squash');
  expect(squashAsk(200, 400)).toBeNull(); // a move up changes nothing
  expect(squashAsk(0, 200)).toBe('open');
  expect(squashAsk(4, 10)).toBe('open');
});

test('only a phone with the settings shut is squashed, and a tap on the lit piece holds it open', () => {
  const on = { phone: true, settings: false, asked: true, held: false };
  expect(squashed(on)).toBe(true);
  expect(squashed({ ...on, phone: false })).toBe(false);
  expect(squashed({ ...on, settings: true })).toBe(false);
  expect(squashed({ ...on, asked: false })).toBe(false);
  expect(squashed({ ...on, held: true })).toBe(false);
});

test('a phone scrolls the whole page, except the pages whose table scrolls in its own box (UX3)', async () => {
  const { pageFlows } = await import('./squash');
  expect(pageFlows(true, 'summary', true)).toBe(true);
  expect(pageFlows(true, 'reports', true)).toBe(true);
  expect(pageFlows(true, null, true)).toBe(true);
  // the tables keep their head on top
  expect(pageFlows(true, 'positions', true)).toBe(false);
  expect(pageFlows(true, 'activity', true)).toBe(false);
  expect(pageFlows(true, 'adpActivity', true)).toBe(false);
  // a desktop, or no data yet: never
  expect(pageFlows(false, 'summary', true)).toBe(false);
  expect(pageFlows(true, 'summary', false)).toBe(false);
});

test('a list that would hardly scroll once everything above it is folded stays open, so the page never jumps between the two', () => {
  const at = (full: number) => squashAsk(80, 30, () => roomAfterFold({ full, view: 400, gain: 280 }));
  expect(roomAfterFold({ full: 1000, view: 400, gain: 280 })).toBe(320);
  expect(at(1000)).toBe('squash');
  expect(at(690)).toBeNull(); // 10 px left to scroll: the browser would pull it to its top, which opens everything again
  expect(at(740)).toBeNull(); // the fold itself would take it back under the 60 px that asked for it
  expect(at(741)).toBe('squash');
  expect(squashAsk(0, 30, () => 0)).toBe('open'); // the top always opens
});
