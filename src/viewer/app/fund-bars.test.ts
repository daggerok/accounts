/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Fundamentals window's one bar (app/fund-bars.ts): the charts and the page as one length, the thumb at the top on the
// charts and gliding down with the window, a drag mapped back to the two scrolls
import { expect, test } from 'bun:test';
import { joinedScroll, splitScroll } from './fund-bars';
import { gutterBars } from './gutter-bars';

const P = { top: 0, height: 4000, clientHeight: 800 };
const box = (top: number) => ({ top, span: 800, clientHeight: 800 });

test('no page scroll known: the bar has nothing to scroll', () => {
  expect(joinedScroll(box(0), null)).toEqual({ top: 0, height: 800, clientHeight: 800 });
  expect(joinedScroll(box(800), null)).toEqual({ top: 0, height: 800, clientHeight: 800 });
});

test('the thumb is at the top on the charts, at span plus the page scroll on the page, and glides between', () => {
  expect(joinedScroll(box(0), P)).toEqual({ top: 0, height: 4800, clientHeight: 800 });
  expect(joinedScroll(box(800), P).top).toBe(800);
  expect(joinedScroll(box(800), { ...P, top: 3200 }).top).toBe(4000);
  expect(joinedScroll(box(400), { ...P, top: 500 }).top).toBe(650);
  expect(joinedScroll(box(0), { ...P, top: 500 }).top).toBe(0);
  expect(joinedScroll(box(800), { ...P, top: 9999 }).top).toBe(4000);
  expect(joinedScroll(box(800), { top: 0, height: 800, clientHeight: 800 })).toEqual({ top: 800, height: 1600, clientHeight: 800 });
});

test('a place on the bar goes back to the two scrolls', () => {
  expect(splitScroll(300, 800, P)).toEqual({ fund: 300, page: 0 });
  expect(splitScroll(800, 800, P)).toEqual({ fund: 800, page: 0 });
  expect(splitScroll(2000, 800, P)).toEqual({ fund: 800, page: 1200 });
  expect(splitScroll(5000, 800, P)).toEqual({ fund: 800, page: 3200 });
  expect(splitScroll(-5, 800, P)).toEqual({ fund: 0, page: 0 });
  expect(splitScroll(500, 800, null)).toEqual({ fund: 500, page: null });
  expect(splitScroll(1200, 800, null)).toEqual({ fund: 800, page: null });
});

test('split and join agree', () => {
  for (const t of [0, 300, 800, 2000, 4000]) {
    const r = splitScroll(t, 800, P);
    expect(joinedScroll(box(r.fund), { ...P, top: r.page! }).top).toBe(t);
  }
});

test('the joined scroll draws a bar in the margin, none without a page', () => {
  const rect = { left: 40, top: 68, right: 984, bottom: 768 };
  const card = { left: 24, top: 0, right: 1000, bottom: 768 };
  const view = { width: 1024, height: 768 };
  const on = gutterBars(rect, card, view, { ...joinedScroll(box(800), { ...P, top: 1200 }), left: 0, width: 944, clientWidth: 944 });
  expect(on.v?.cross).toBe(1012);
  expect(on.v?.start).toBe(68);
  expect(on.v?.len).toBe(700);
  expect(on.v?.thumb).toBeCloseTo(116.667, 2);
  expect(on.v?.at).toBeCloseTo(291.667, 2);
  const off = gutterBars(rect, card, view, { ...joinedScroll(box(0), null), left: 0, width: 944, clientWidth: 944 });
  expect(off.v).toBeNull();
  expect(off.l).toBeNull();
});
