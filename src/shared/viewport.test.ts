/// <reference types="bun" />
/// <reference lib="esnext" />
// The chart window (plan accounts-candles-plan, phase 4): expected values worked by hand. Made-up dates only
import { expect, test } from 'bun:test';
import { clampWin, datesOfWin, fitNewest, panDays, sameWin, winOfDates, winOfDays, winSize, zoomDays } from './viewport';

/** a day number for each of `n` items, one a day: day i is item i */
const daily = (n: number) => Array.from({ length: n }, (_, i) => i);
/** three month ends, then a value every day for 11 days (the 401k before and after its daily table) */
const mixed = [0, 30, 60, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100];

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

test('zoomDays in: the day under the pointer keeps its place (right end, left end); the stretch of time halves', () => {
  const days = daily(100);
  const win = { from: 10, to: 29 }; // days 10 to 29
  // half of 19 days = 9.5, ending at day 29: from day 19.5, so items 20..29
  expect(zoomDays(days, win, 29, 0.5, 5, 100)).toEqual({ from: 20, to: 29 });
  // at the left end: days 10 to 19.5
  expect(zoomDays(days, win, 10, 0.5, 5, 100)).toEqual({ from: 10, to: 19 });
});

test('zoomDays on uneven points: halving the time keeps the dense days, not half of the points', () => {
  // days 0 to 100 (14 points), halved at the right end: days 50 to 100, the month end at 60 and the 11 daily values
  expect(zoomDays(mixed, { from: 0, to: 13 }, 100, 0.5, 5, 14)).toEqual({ from: 2, to: 13 });
});

test('zoomDays out: grows around the anchor, slides back inside the series, stops at max (the candle floor)', () => {
  const days = daily(100);
  // 9 days x 3 = 27 days ending at day 29: from day 2
  expect(zoomDays(days, { from: 20, to: 29 }, 29, 3, 5, 100)).toEqual({ from: 2, to: 29 });
  // x 10 = 90 days ending at 29: days -61..29 slide to 0..90
  expect(zoomDays(days, { from: 20, to: 29 }, 29, 10, 5, 100)).toEqual({ from: 0, to: 90 });
  // the floor lets 40 fit: 60..99 and no further
  expect(zoomDays(days, { from: 90, to: 99 }, 99, 10, 5, 40)).toEqual({ from: 60, to: 99 });
  const full = { from: 60, to: 99 };
  expect(zoomDays(days, full, 99, 2, 5, 40)).toBe(full);
});

test('zoomDays: never under the minimum, a window already narrower keeps its width, a tiny step changes nothing', () => {
  expect(zoomDays(daily(10), { from: 0, to: 9 }, 0, 0.1, 5, 10)).toEqual({ from: 0, to: 4 });
  // 1M of M candles shows 2: zooming in keeps 2, zooming out x2 gives 2 days ending at the anchor
  const two = { from: 8, to: 9 };
  expect(zoomDays(daily(10), two, 9, 0.5, 5, 10)).toBe(two);
  expect(zoomDays(daily(10), two, 9, 2, 5, 10)).toEqual({ from: 7, to: 9 });
  // 19 days x 1.01 still holds the same 20 items: the same window back, the gesture keeps adding to its factor
  const win = { from: 0, to: 19 };
  expect(zoomDays(daily(100), win, 5, 1.01, 5, 100)).toBe(win);
});

test('fitNewest: the newest that fit, never before the period start', () => {
  // 520 W candles (10 years), 72 fit on a phone: the newest 72
  expect(fitNewest(520, 72)).toEqual({ from: 448, to: 519 });
  // the period starts later than that: from its start
  expect(fitNewest(520, 72, 500)).toEqual({ from: 500, to: 519 });
  expect(fitNewest(10, 72)).toEqual({ from: 0, to: 9 });
  expect(winSize(fitNewest(520, 72))).toBe(72);
});

test('panDays: moves by days, keeps the stretch of time, stops at both ends with its item count', () => {
  const days = daily(100);
  expect(panDays(days, { from: 10, to: 19 }, 5)).toEqual({ from: 15, to: 24 });
  expect(panDays(days, { from: 10, to: 19 }, -20)).toEqual({ from: 0, to: 9 });
  expect(panDays(days, { from: 80, to: 99 }, 7)).toEqual({ from: 80, to: 99 });
  // 2.6 days back: days 77.4 to 96.4, the nearest items 77..96
  expect(panDays(days, { from: 80, to: 99 }, -2.6)).toEqual({ from: 77, to: 96 });
  // the 10 daily days moved back a month: days 60 to 70 hold one month end
  expect(panDays(mixed, { from: 3, to: 13 }, -30)).toEqual({ from: 2, to: 2 });
  const win = { from: 10, to: 19 };
  expect(panDays(days, win, 0.2)).toBe(win);
});

test('winOfDays: the items between two days; a stretch between two items gives the one nearest its middle', () => {
  expect(winOfDays(mixed, 25, 92)).toEqual({ from: 1, to: 5 });
  // between the month ends at 30 and 60: the middle 42.5 is nearer to 30, the middle 54 to 60
  expect(winOfDays(mixed, 35, 50)).toEqual({ from: 1, to: 1 });
  expect(winOfDays(mixed, 50, 58)).toEqual({ from: 2, to: 2 });
  expect(winOfDays([], 0, 1)).toEqual({ from: 0, to: -1 });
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
