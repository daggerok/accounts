/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { bigDonutWidth, foldSlices, sliceColors } from './Donut';

describe('bigDonutWidth', () => {
  test('leaves the head and every legend row under the donut', () => {
    expect(bigDonutWidth(8)).toBe('max(140px, min(100%, calc(100dvh - 22rem)))');
    expect(bigDonutWidth(2)).toBe('max(140px, min(100%, calc(100dvh - 13rem)))');
  });
});

describe('foldSlices', () => {
  test('folds past 7 slices into Other', () => {
    const s = Array.from({ length: 10 }, (_, i) => ({ name: `s${i}`, value: 10 - i, pct: 10 - i }));
    const out = foldSlices(s, 'Other');
    expect(out.length).toBe(8);
    expect(out[7]).toEqual({ name: 'Other', value: 6, pct: 6 });
  });
});

test('a slice already named Other joins the folded rest: one Other, unique names, colours by name', () => {
  const s = ['a', 'Other', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map((name, i) => ({ name, value: 10 - i, pct: 10 - i }));
  const out = foldSlices(s, 'Other');
  expect(out.map((x) => x.name)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'Other']);
  expect(out[7]!.value).toBe(1 + 2 + 9); // h, i and the slice of its own
  const color = sliceColors(s, 'Other');
  expect([color('a'), color('b'), color('Other'), color('i')]).toEqual(['var(--s1)', 'var(--s2)', 'var(--s-other)', 'var(--s-other)']);
});

test('the donut and its legend stand on tracks the legend cannot widen (owner 2026-12-21: no jumping on a pill switch)', async () => {
  const src = await Bun.file(new URL('./Donut.tsx', import.meta.url)).text();
  expect(src).toContain('grid-cols-[minmax(0,1fr)] items-center');
  expect(src).toContain('@md:grid-cols-[minmax(0,1fr)_140px_minmax(0,1fr)]');
});
