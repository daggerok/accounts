/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MIN_THUMB, gutterBars, movedAxes, sameBars, scrollFor, scrollMoves, scrollOf } from './gutter-bars';
import { Z } from '../ui/layers';

// a wide window with the 24 px gutter: the card fills the page down to the footer strip, the table box sits inside it
const view = { width: 1456, height: 829 };
const frame = { left: 24, top: 130, right: 1432, bottom: 805 };
const box = { left: 40, top: 200, right: 1416, bottom: 790 };
const tall = { top: 0, left: 0, height: 3000, width: 2000, clientHeight: 590, clientWidth: 1376 };

test('the vertical bar lies in the middle of the right and the left gutters, along the box', () => {
  const { v, l } = gutterBars(box, frame, view, tall);
  expect(v).toEqual({ cross: 1444, start: 200, len: 590, thumb: (590 * 590) / 3000, at: 0 });
  expect(l).toEqual({ ...v!, cross: 12 });
});

test('the horizontal bar lies in the footer strip under the card and in the gutter above it', () => {
  const { h, t } = gutterBars(box, frame, view, tall);
  expect(h).toEqual({ cross: 817, start: 40, len: 1376, thumb: (1376 * 1376) / 2000, at: 0 });
  expect(t).toEqual({ ...h!, cross: 118 });
});

test('the thumb follows the scroll and reaches the end of its track at the end', () => {
  const end = gutterBars(box, frame, view, { ...tall, top: 3000 - 590, left: 2000 - 1376 });
  expect(end.v!.at + end.v!.thumb).toBeCloseTo(590);
  expect(end.h!.at + end.h!.thumb).toBeCloseTo(1376);
  const half = gutterBars(box, frame, view, { ...tall, top: (3000 - 590) / 2 });
  expect(half.v!.at).toBeCloseTo((590 - half.v!.thumb) / 2);
});

test('no bar where nothing scrolls, a short thumb is never below the minimum', () => {
  expect(gutterBars(box, frame, view, { ...tall, height: 590, width: 1376 })).toEqual({ v: null, l: null, h: null, t: null });
  const long = gutterBars(box, frame, view, { ...tall, height: 1_000_000 });
  expect(long.v!.thumb).toBe(MIN_THUMB);
});

test('a card longer than the window (a phone page that scrolls): bars only where the box and the gutters are on screen', () => {
  const page = gutterBars({ left: 16, top: -300, right: 359, bottom: 1500 }, { left: 16, top: -400, right: 375 - 16, bottom: 1600 }, { width: 375, height: 700 }, tall);
  // the vertical one along the visible part of the box only
  expect(page.v!.start).toBe(0);
  expect(page.v!.len).toBe(700);
  // under the card is off screen: the bar lies in the footer strip of the window; the gutter above it is gone
  expect(page.h!.cross).toBe(700 - 8);
  expect(page.t).toBeNull();
  // the box below the window: no horizontal bar
  expect(gutterBars({ ...box, top: 900, bottom: 1500 }, frame, view, tall).h).toBeNull();
  // the right gutter holds the page's scrollbar room too: the bottom strip is as tall as the left gutter
  expect(gutterBars(box, { ...frame, right: 1417 }, view, tall).h!.cross).toBe(817);
  // a card at the window's left edge has no left gutter
  expect(gutterBars(box, { ...frame, left: 0 }, view, tall).l).toBeNull();
});

test('a drag or a press on the track maps the thumb back to the scroll position, kept inside the track', () => {
  const { v } = gutterBars(box, frame, view, tall);
  const room = v!.len - v!.thumb;
  expect(scrollFor(v!, 0, 3000, 590)).toBe(0);
  expect(scrollFor(v!, room, 3000, 590)).toBe(2410);
  expect(scrollFor(v!, room / 2, 3000, 590)).toBeCloseTo(1205);
  expect(scrollFor(v!, -50, 3000, 590)).toBe(0);
  expect(scrollFor(v!, room + 50, 3000, 590)).toBe(2410);
});

test('a scroll down shows only the bars that scroll down, a sideways one only the sideways bars', () => {
  expect(movedAxes({ top: 0, left: 0 }, { top: 120, left: 0 })).toEqual({ down: true, across: false });
  expect(movedAxes({ top: 120, left: 0 }, { top: 120, left: 40 })).toEqual({ down: false, across: true });
  expect(movedAxes({ top: 0, left: 0 }, { top: 10, left: 10 })).toEqual({ down: true, across: true });
  expect(movedAxes({ top: 5, left: 5 }, { top: 5, left: 5 })).toEqual({ down: false, across: false });
});

test('a control in a gutter (Clear Filters) is drawn over the bars, the bars under the sticky tabs panel', () => {
  const css = readFileSync(join(__dirname, '..', 'index.css'), 'utf8');
  const z = (re: RegExp, text: string): number => Number(text.match(re)?.[1]);
  const bars = z(/\.gutter-bar \{[^}]*z-index: (\d+)/, css);
  const control = z(/\[data-over-bars\] \{[^}]*z-index: (\d+)/, css);
  const tabs = z(/z-(\d+)/, Z.tabs); // the tabs panel rung of ui/layers.ts
  expect(bars).toBeGreaterThan(10); // over the cards' sticky parts and z-10 controls
  expect(control).toBeGreaterThan(bars);
  expect(tabs).toBeGreaterThan(control); // the tabs panel and its menus cover both when the page scrolls under it
  // the button carries no z-10 of its own that would put it back under the bar
  const positions = readFileSync(join(__dirname, '..', 'ui', 'ClearFilters.tsx'), 'utf8'); // the button moved out of Positions.tsx (animation, 2026-12-14)
  const at = positions.indexOf('data-clear-filters');
  const button = positions.slice(positions.lastIndexOf('<button', at), positions.indexOf('\n', at));
  expect(button).toContain('data-over-bars');
  expect(button).not.toMatch(/\bz-\d/);
});

test('sameBars: equal measures keep the state, a moved thumb does not', () => {
  const a = gutterBars(box, frame, view, tall);
  expect(sameBars(a, gutterBars(box, frame, view, tall))).toBe(true);
  expect(sameBars(a, gutterBars(box, frame, view, { ...tall, top: 100 }))).toBe(false);
  expect(sameBars(a, gutterBars(box, frame, view, { ...tall, height: 500, clientHeight: 590 }))).toBe(false);
});

test('scrollMoves: the page and a scroller around the box, not another table or the box itself', () => {
  // a made-up tree: page > around > el, and page > other
  const el = { contains: (n: unknown) => n === el };
  const around = { contains: (n: unknown) => n === el || n === around };
  const other = { contains: (n: unknown) => n === other };
  const page = { contains: () => true };
  expect(scrollMoves({ nodeType: 9 }, el)).toBe(true);
  expect(scrollMoves(around, el)).toBe(true);
  expect(scrollMoves(page, el)).toBe(true);
  expect(scrollMoves(other, el)).toBe(false);
  expect(scrollMoves(el, el)).toBe(false);
  expect(scrollMoves(null, el)).toBe(false);
});

test('scrollOf takes the way down from a virtual scroll when there is one', () => {
  const el = { scrollTop: 5, scrollLeft: 7, scrollHeight: 1600, scrollWidth: 900, clientHeight: 800, clientWidth: 600 };
  const own = { top: 5, left: 7, height: 1600, width: 900, clientHeight: 800, clientWidth: 600 };
  expect(scrollOf(el)).toEqual(own);
  expect(scrollOf(el, { top: 2000, height: 4800, clientHeight: 800 })).toEqual({ top: 2000, left: 7, height: 4800, width: 900, clientHeight: 800, clientWidth: 600 });
  expect(scrollOf(el, null)).toEqual(own);
});
