/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { tipSpot } from './tip-spot';

const view = { width: 1000, height: 800 };

test('a tooltip opens on the side with more room, inside the window', () => {
  // a line low on the screen: over it, growing up from 4 px above the line
  expect(tipSpot({ anchor: { left: 100, top: 700, bottom: 716 }, width: 360, view })).toEqual({ left: 100, bottom: 104, maxHeight: 688 });
  // a line high on the screen: under it
  expect(tipSpot({ anchor: { left: 100, top: 100, bottom: 116 }, width: 360, view })).toEqual({ left: 100, top: 120, maxHeight: 672 });
  // near the right edge it moves left to stay 8 px inside; never past the left edge on a narrow window
  expect(tipSpot({ anchor: { left: 900, top: 700, bottom: 716 }, width: 360, view }).left).toBe(632);
  expect(tipSpot({ anchor: { left: 20, top: 700, bottom: 716 }, width: 360, view: { width: 320, height: 800 } }).left).toBe(8);
});
