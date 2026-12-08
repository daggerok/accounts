/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { deckFrames, deckMove, railGo } from './fund-deck';

test('the deck moves down to the page, up to the chart, around from the end of the page, nowhere when the view stays', () => {
  expect(deckMove('chart', 'page', 'rail')).toBe('down');
  expect(deckMove('page', 'chart', 'top')).toBe('up');
  expect(deckMove('page', 'chart', 'tab')).toBe('up');
  expect(deckMove('page', 'chart', 'pill')).toBe('up');
  expect(deckMove('page', 'chart', 'bottom')).toBe('wrap');
  expect(deckMove('chart', 'chart', 'pill')).toBeNull();
});

test('down and around come in from below, up from above', () => {
  expect(deckFrames('wrap')).toEqual(deckFrames('down'));
  expect(deckFrames('down')).toEqual({ enter: 'translateY(100%)', leave: 'translateY(-100%)' });
  expect(deckFrames('up')).toEqual({ enter: 'translateY(-100%)', leave: 'translateY(100%)' });
});

test('only a wheel turning down on the rail goes to the page', () => {
  expect(railGo(1)).toBe(true);
  expect(railGo(0)).toBe(false);
  expect(railGo(-5)).toBe(false);
});
