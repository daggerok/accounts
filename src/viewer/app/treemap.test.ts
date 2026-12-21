/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { treemap } from './treemap';

test('every area is its share of the box and the tiles fill it without overlap', () => {
  const items = [{ key: 'A', weight: 6 }, { key: 'B', weight: 6 }, { key: 'C', weight: 4 }, { key: 'D', weight: 3 }, { key: 'E', weight: 2 }, { key: 'F', weight: 2 }, { key: 'G', weight: 1 }];
  const rects = treemap(items, 100, 60);
  expect(rects.length).toBe(7);
  const total = 24;
  rects.forEach((r) => expect(r.w * r.h).toBeCloseTo((items.find((i) => i.key === r.key)!.weight / total) * 6000, 6));
  expect(rects.reduce((s, r) => s + r.w * r.h, 0)).toBeCloseTo(6000, 6);
  rects.forEach((r) => { expect(r.x).toBeGreaterThanOrEqual(-1e-9); expect(r.y).toBeGreaterThanOrEqual(-1e-9); expect(r.x + r.w).toBeLessThanOrEqual(100 + 1e-9); expect(r.y + r.h).toBeLessThanOrEqual(60 + 1e-9); });
  rects.forEach((a, i) => rects.slice(i + 1).forEach((b) => {
    const overlapW = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const overlapH = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    expect(overlapW > 1e-9 && overlapH > 1e-9).toBe(false);
  }));
});

test('the largest comes first; zero weights are dropped; nothing in, nothing out', () => {
  expect(treemap([{ key: 'a', weight: 1 }, { key: 'b', weight: 3 }, { key: 'z', weight: 0 }]).map((r) => r.key)).toEqual(['b', 'a']);
  expect(treemap([])).toEqual([]);
  const one = treemap([{ key: 'only', weight: 5 }], 100, 60);
  expect(one).toEqual([{ key: 'only', x: 0, y: 0, w: 100, h: 60 }]);
});
