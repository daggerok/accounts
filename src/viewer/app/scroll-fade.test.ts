/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { stuckParts } from './scroll-fade';

test('the fade starts after a head and a foot stuck in the box, and at its edge without them', () => {
  expect(stuckParts({ position: 'sticky', height: 52 }, { position: 'sticky', height: 33 })).toEqual({ head: 52, foot: 33 });
  expect(stuckParts({ position: 'static', height: 52 }, null)).toEqual({ head: 0, foot: 0 });
  expect(stuckParts(null, null)).toEqual({ head: 0, foot: 0 });
});
