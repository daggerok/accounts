/// <reference types="bun" />
/// <reference lib="esnext" />
// The chart window (plan accounts-candles-plan, phase 4): expected values worked by hand. Made-up dates only
import { expect, test } from 'bun:test';
import { clampWin, datesOfWin, fitNewest, panBy, sameWin, winOfDates, winSize, zoomAt } from './viewport';

test('clampWin: an end past the series slides back with its width, too wide keeps the newest, too narrow grows right', () => {
  expect(clampWin({ from: -3, to: 4 }, 10, 2, 10)).toEqual({ from: 0, to: 7 });
  expect(clampWin({ from: 7, to: 12 }, 10, 2, 10)).toEqual({ from: 4, to: 9 });
  // 29 items asked, 10 there: all 10
  expect(clampWin({ from: 2, to: 30 }, 10, 2, 10)).toEqual({ from: 0, to: 9 });
  // at most 4: the newest 4 of 0..9
  expect(clampWin({ from: 0, to: 9 }, 10, 2, 4)).toEqual({ from: 6, to: 9 });
  // at least 5: 8..8 grows to 8..12, slides back to 5..9
  expect(clampWin({ from: 8, to: 8 }, 10, 5, 10)).toEqual({ from: 5, to: 9 });
  // fewer items than the minimum: all of them
  expect(clampWin({ from: 1, to: 1 }, 3, 10, 3)).toEqual({ from: 0, to: 2 });
  expect(clampWin({ from: 0, to: 5 }, 0, 5, 10)).toEqual({ from: 0, to: -1 });
});

test('zoomAt in: the item under the pointer keeps its place (right end, left end, the middle between two items)', () => {
  const win = { from: 10, to: 29 }; // 20 items
  // half: 10 items; the anchor at the right end stays the last item
  expect(zoomAt(win, 29, 0.5, 100, 5, 100)).toEqual({ from: 20, to: 29 });
  // at the left end it stays the first
  expect(zoomAt(win, 10, 0.5, 100, 5, 100)).toEqual({ from: 10, to: 19 });
  // 19.5 is the middle of 10..29: the middle of the new 10 items, 15..24, is 19.5 again
  expect(zoomAt(win, 19.5, 0.5, 100, 5, 100)).toEqual({ from: 15, to: 24 });
  // a quarter of the way in (anchor 15 of 10..29, share 5/19): from = round(15 - 5/19 * 9) = round(12.63) = 13
  expect(zoomAt(win, 15, 0.5, 100, 5, 100)).toEqual({ from: 13, to: 22 });
});

test('zoomAt out: grows around the anchor, slides back inside the series, stops at max (the candle floor)', () => {
  // 10 items x 3 = 30, anchored at the last item: 0..29
  expect(zoomAt({ from: 20, to: 29 }, 29, 3, 100, 5, 100)).toEqual({ from: 0, to: 29 });
  // x 10 = 100 wanted, anchored at 29: -70..29 slides to 0..99
  expect(zoomAt({ from: 20, to: 29 }, 29, 10, 100, 5, 100)).toEqual({ from: 0, to: 99 });
  // the floor lets 40 fit: 60..99 and no further
  expect(zoomAt({ from: 90, to: 99 }, 99, 10, 100, 5, 40)).toEqual({ from: 60, to: 99 });
  expect(zoomAt({ from: 60, to: 99 }, 99, 2, 100, 5, 40)).toEqual({ from: 60, to: 99 });
});

test('zoomAt: never under the minimum, a window already narrower keeps its width, a tiny step changes nothing', () => {
  expect(zoomAt({ from: 0, to: 9 }, 0, 0.1, 10, 5, 10)).toEqual({ from: 0, to: 4 });
  // 1M of M candles shows 2: zooming in keeps 2, zooming out x2 gives 4 ending at the anchor
  expect(zoomAt({ from: 8, to: 9 }, 9, 0.5, 10, 5, 10)).toEqual({ from: 8, to: 9 });
  expect(zoomAt({ from: 8, to: 9 }, 9, 2, 10, 5, 10)).toEqual({ from: 6, to: 9 });
  // 20 x 1.01 = 20.2 rounds to 20: the same window back, the gesture keeps adding to its factor
  const win = { from: 0, to: 19 };
  expect(zoomAt(win, 5, 1.01, 100, 5, 100)).toBe(win);
});

test('fitNewest: the newest that fit, never before the period start', () => {
  // 520 W candles (10 years), 72 fit on a phone: the newest 72
  expect(fitNewest(520, 72)).toEqual({ from: 448, to: 519 });
  // the period starts later than that: from its start
  expect(fitNewest(520, 72, 500)).toEqual({ from: 500, to: 519 });
  expect(fitNewest(10, 72)).toEqual({ from: 0, to: 9 });
  expect(winSize(fitNewest(520, 72))).toBe(72);
});

test('panBy: moves by whole items, stops at both ends with its width', () => {
  expect(panBy({ from: 10, to: 19 }, 5, 100)).toEqual({ from: 15, to: 24 });
  expect(panBy({ from: 10, to: 19 }, -20, 100)).toEqual({ from: 0, to: 9 });
  expect(panBy({ from: 80, to: 99 }, 7, 100)).toEqual({ from: 80, to: 99 });
  expect(panBy({ from: 80, to: 99 }, -2.6, 100)).toEqual({ from: 77, to: 96 });
});

test('winOfDates and datesOfWin: points round trip; a candle half inside counts; a gap gives the nearest item', () => {
  const points = ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09'].map((date) => ({ date }));
  expect(winOfDates(points, { from: '2026-01-06', to: '2026-01-08' })).toEqual({ from: 1, to: 3 });
  expect(datesOfWin(points, { from: 1, to: 3 })).toEqual({ from: '2026-01-06', to: '2026-01-08' });
  expect(winOfDates(points, datesOfWin(points, { from: 0, to: 4 }))).toEqual({ from: 0, to: 4 });
  // a weekend between two days: the nearest item
  expect(winOfDates(points, { from: '2026-01-10', to: '2026-01-11' })).toEqual({ from: 4, to: 4 });
  const weeks = [
    { from: '2026-01-05', date: '2026-01-09' },
    { from: '2026-01-12', date: '2026-01-16' },
    { from: '2026-01-20', date: '2026-01-23' },
  ];
  // the line showed Wed 7th to Tue 13th: both weeks it touches
  expect(winOfDates(weeks, { from: '2026-01-07', to: '2026-01-13' })).toEqual({ from: 0, to: 1 });
  // back to the line: from the first close of the first week to the last close of the second
  expect(datesOfWin(weeks, { from: 0, to: 1 })).toEqual({ from: '2026-01-05', to: '2026-01-16' });
  expect(winOfDates(points, datesOfWin(weeks, { from: 0, to: 1 }))).toEqual({ from: 0, to: 4 });
  expect(sameWin({ from: 1, to: 2 }, { from: 1, to: 2 })).toBe(true);
  expect(sameWin({ from: 1, to: 2 }, { from: 1, to: 3 })).toBe(false);
});
