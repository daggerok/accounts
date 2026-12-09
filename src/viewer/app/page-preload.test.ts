/// <reference types="bun" />
/// <reference lib="esnext" />
import { describe, expect, test } from 'bun:test';
import { preloadPage } from './page-preload';

describe('preloadPage', () => {
  test('waits for every shown chart', () => {
    expect(preloadPage(['M', 'W', 'D'], new Set(['M', 'W']))).toBe(false);
    expect(preloadPage(['M', 'W', 'D'], new Set(['M', 'W', 'D']))).toBe(true);
    expect(preloadPage(['D'], new Set(['D']))).toBe(true);
    expect(preloadPage(['D'], new Set())).toBe(false);
  });
  test('nothing shown is ready; extra done intervals do not matter', () => {
    expect(preloadPage([], new Set())).toBe(true);
    expect(preloadPage(['W'], new Set(['D', 'W']))).toBe(true);
  });
});
