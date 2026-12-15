/// <reference types="bun" />
/// <reference lib="esnext" />
import { describe, expect, test } from 'bun:test';
import { diffKeys, lefts, nearViewport, staggerDelays } from './flip';

describe('table transitions: pure parts', () => {
  test('diffKeys finds what came and what went, in list order', () => {
    expect(diffKeys(['a', 'b', 'c', 'd'], ['b', 'x', 'd', 'y'])).toEqual({ entered: ['x', 'y'], left: ['a', 'c'], sameSet: false });
  });
  test('diffKeys: the same set in another order is a sort, not a change', () => {
    expect(diffKeys(['a', 'b', 'c'], ['c', 'a', 'b'])).toEqual({ entered: [], left: [], sameSet: true });
  });
  test('diffKeys: Clear Filters after a filter brings the rows back', () => {
    expect(diffKeys(['a', 'c'], ['a', 'b', 'c', 'd'])).toEqual({ entered: ['b', 'd'], left: [], sameSet: false });
  });
  test('staggerDelays: 20 ms apart while the cap allows', () => {
    expect(staggerDelays(4, 260, { stepMs: 20, capMs: 700 })).toEqual([0, 20, 40, 60]);
  });
  test('staggerDelays: 100 rows are squeezed so the last ends at the cap (700 - 260 = 440 over 99 gaps)', () => {
    const d = staggerDelays(100, 260, { stepMs: 20, capMs: 700 });
    expect(d.length).toBe(100);
    expect(d[0]).toBe(0);
    expect(d[99]! + 260).toBeLessThanOrEqual(700.5);
    expect(d[99]!).toBeCloseTo(440, 0);
  });
  test('staggerDelays: one item starts at once, none gives nothing, a cap below the duration gives all zeros', () => {
    expect(staggerDelays(1, 260, { stepMs: 20, capMs: 700 })).toEqual([0]);
    expect(staggerDelays(0, 260, { stepMs: 20, capMs: 700 })).toEqual([]);
    expect(staggerDelays(3, 260, { stepMs: 20, capMs: 200 })).toEqual([0, 0, 0]);
  });
  test('nearViewport: a row inside, just above within the margin, and far below', () => {
    expect(nearViewport(500, 50, 400, 600, 300)).toBe(true);
    expect(nearViewport(150, 50, 400, 600, 300)).toBe(true); // bottom 200 >= 100
    expect(nearViewport(40, 50, 400, 600, 300)).toBe(false); // bottom 90 < 100
    expect(nearViewport(2000, 50, 400, 600, 300)).toBe(false);
  });
  test('lefts: running sum of widths', () => {
    expect(lefts([100, 50, 70])).toEqual([0, 100, 150]);
    expect(lefts([])).toEqual([]);
  });
});
