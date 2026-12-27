/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { sideMarks, stuckParts } from './scroll-fade';

test('the fade starts after a head and a foot stuck in the box, and at its edge without them', () => {
  expect(stuckParts({ position: 'sticky', height: 52 }, { position: 'sticky', height: 33 })).toEqual({ head: 52, foot: 33 });
  expect(stuckParts({ position: 'static', height: 52 }, null)).toEqual({ head: 0, foot: 0 });
  expect(stuckParts(null, null)).toEqual({ head: 0, foot: 0 });
});

test('a wide table fades at the right until its last column is in view, and at its first column once something went under it', () => {
  expect(sideMarks(0, 340, 900)).toEqual({ side: true, past: false });
  expect(sideMarks(200, 340, 900)).toEqual({ side: true, past: true });
  expect(sideMarks(560, 340, 900)).toEqual({ side: false, past: true });
  expect(sideMarks(0, 900, 900)).toEqual({ side: false, past: false });
});
