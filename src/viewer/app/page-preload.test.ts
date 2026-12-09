/// <reference types="bun" />
/// <reference lib="esnext" />
import { describe, expect, test } from 'bun:test';
import { markLoading, markShown, preloadPage } from './page-preload';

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

describe('markShown and markLoading', () => {
  test('a chart that shows is added once, a chart drawn again leaves the set', () => {
    const none: ReadonlySet<string> = new Set();
    const d = markShown(none, 'D');
    expect(Array.from(d)).toEqual(['D']);
    expect(markShown(d, 'D')).toBe(d); // the same set: no new draw
    const dw = markShown(d, 'W');
    expect(preloadPage(['D', 'W'], dw)).toBe(true);
    const w = markLoading(dw, 'D');
    expect(Array.from(w)).toEqual(['W']);
    expect(preloadPage(['D', 'W'], w)).toBe(false); // the borders hide again until D has shown
    expect(markLoading(w, 'D')).toBe(w);
    expect(Array.from(dw)).toEqual(['D', 'W']); // never changed in place
  });
});
