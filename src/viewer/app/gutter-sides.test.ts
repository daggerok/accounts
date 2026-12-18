/// <reference types="bun" />
/// <reference lib="esnext" />
import { afterAll, expect, test } from 'bun:test';
import { gutterSides, parseSides, saveSides, toggleSide } from './gutter-sides';

// the store is shared by every test file of the run: leave the default sides behind, not the empty choice of the last test
afterAll(() => gutterSides.set(parseSides(null)));

test('right and bottom by default, an empty choice means no bars, unknown words are dropped', () => {
  expect(parseSides(null)).toEqual(['right', 'bottom']);
  expect(parseSides(undefined)).toEqual(['right', 'bottom']);
  expect(parseSides('')).toEqual([]);
  expect(parseSides('top,left,right,bottom')).toEqual(['right', 'bottom', 'left', 'top']);
  expect(parseSides('left,middle')).toEqual(['left']);
});

test('a side switches on and off, the order stays', () => {
  expect(toggleSide(['right', 'bottom'], 'left')).toEqual(['right', 'bottom', 'left']);
  expect(toggleSide(['right', 'bottom', 'left'], 'right')).toEqual(['bottom', 'left']);
  expect(toggleSide(['bottom'], 'bottom')).toEqual([]);
  expect(toggleSide([], 'top')).toEqual(['top']);
});

test('a choice is shown at once and kept as the sides joined by commas', () => {
  const kept: Record<string, string> = {};
  saveSides(['left', 'top'], { setItem: (k, v) => { kept[k] = v; } });
  expect(gutterSides.get()).toEqual(['left', 'top']);
  expect(kept['accounts.scrollbars']).toBe('left,top');
  saveSides([], { setItem: (k, v) => { kept[k] = v; } });
  expect(kept['accounts.scrollbars']).toBe('');
  expect(parseSides(kept['accounts.scrollbars'])).toEqual([]);
});
