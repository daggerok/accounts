/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { isOutside } from './outside-press';

const node = (name: string) => ({ name }) as unknown as Node;
const box = (...inside: Node[]) => ({ contains: (n: Node) => inside.indexOf(n) >= 0 });

test('a press inside any of the boxes is not outside; inside none is', () => {
  const a = node('a'); const b = node('b'); const c = node('c');
  expect(isOutside(a, [box(a), box(b)])).toBe(false);
  expect(isOutside(b, [box(a), box(b)])).toBe(false);
  expect(isOutside(c, [box(a), box(b)])).toBe(true);
});

test('a box not drawn yet (null) holds nothing, and no boxes at all means every press is outside', () => {
  const a = node('a');
  expect(isOutside(a, [null, undefined, box(a)])).toBe(false);
  expect(isOutside(a, [null])).toBe(true);
  expect(isOutside(a, [])).toBe(true);
});

test('a press with no target is outside', () => {
  expect(isOutside(null, [box(node('a'))])).toBe(true);
});
