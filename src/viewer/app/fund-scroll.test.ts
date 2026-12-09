/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { aligned, onEnd, onGo, onScroll, scrollRest, settleLeast, settleTo, topOf, wrapFrames, wraps, type ScrollState } from './fund-scroll';

test('a gesture goes on after 12% of the height, at least 48 px, at most 96 px, else it returns', () => {
  expect(settleLeast(800)).toBe(96);
  expect(settleLeast(1040)).toBe(96);
  expect(settleLeast(600)).toBe(72);
  expect(settleTo(100, 1040, 'chart')).toBe('page');
  expect(settleLeast(300)).toBe(48);
  expect(settleLeast(0)).toBe(48);
  expect(settleTo(96, 800, 'chart')).toBe('page');
  expect(settleTo(95, 800, 'chart')).toBe('chart');
  expect(settleTo(-96, 800, 'page')).toBe('chart');
  expect(settleTo(-95, 800, 'page')).toBe('page');
  expect(settleTo(-200, 800, 'chart')).toBe('chart');
  expect(settleTo(10, 800, 'page')).toBe('page');
});

test('the page view rests at the end of the span, the chart at 0, within 2 px', () => {
  expect(topOf('page', 800)).toBe(800);
  expect(topOf('chart', 800)).toBe(0);
  expect(aligned(799, 'page', 800)).toBe(true);
  expect(aligned(797, 'page', 800)).toBe(false);
  expect(aligned(1.5, 'chart', 800)).toBe(true);
  expect(scrollRest('page', 800)).toEqual({ rest: 'page', start: null, flight: null, last: 800 });
});

test('a notch down from the chart goes on to the page with a smooth scroll of ours', () => {
  const s1 = onScroll(scrollRest('chart', 800), 60, 800);
  expect(s1).toEqual({ rest: 'chart', start: 0, flight: null, last: 60 });
  const s2 = onScroll(s1, 100, 800);
  expect(s2.start).toBe(0);
  expect(s2.last).toBe(100);
  const end = onEnd(s2, 100, 800);
  expect(end).toEqual({ next: { rest: 'page', start: null, flight: 'page', last: 100 }, to: 'page', move: true });
  const glide = onScroll(end.next, 400, 800);
  expect(glide).toEqual({ rest: 'page', start: null, flight: 'page', last: 400 });
  expect(onEnd(glide, 800, 800)).toEqual({ next: scrollRest('page', 800), to: 'page', move: false });
});

test('a peek returns', () => {
  expect(onEnd(onScroll(scrollRest('chart', 800), 50, 800), 50, 800)).toEqual({ next: { rest: 'chart', start: null, flight: 'chart', last: 50 }, to: 'chart', move: true });
});

test('the reader turns back during our glide: a nudge keeps the view, a longer move turns it', () => {
  const f: ScrollState = { rest: 'page', start: null, flight: 'page', last: 400 };
  const t1 = onScroll(f, 380, 800);
  expect(t1).toEqual({ rest: 'page', start: 400, flight: null, last: 380 });
  const nudge = onEnd(t1, 380, 800);
  expect(nudge.to).toBe('page');
  expect(nudge.move).toBe(true);
  const back = onEnd(onScroll(t1, 250, 800), 250, 800);
  expect(back.to).toBe('chart');
  expect(back.move).toBe(true);
  // half a pixel of jitter is no takeover
  expect(onScroll(f, 399.5, 800)).toEqual({ ...f, last: 399.5 });
});

test('a scroll chained out of the top of the page goes to the chart; an end with no gesture stays', () => {
  const up = onEnd(onScroll(scrollRest('page', 800), 700, 800), 700, 800);
  expect(up.to).toBe('chart');
  expect(up.move).toBe(true);
  expect(onEnd(scrollRest('chart', 800), 0, 800)).toEqual({ next: scrollRest('chart', 800), to: 'chart', move: false });
});

test('an asked view glides there unless it is already shown', () => {
  expect(onGo(scrollRest('chart', 800), 'page', 0, 800)).toEqual({ next: { rest: 'page', start: null, flight: 'page', last: 0 }, move: true });
  expect(onGo(scrollRest('page', 800), 'page', 800, 800)).toEqual({ next: scrollRest('page', 800), move: false });
});

test('only a pull past the end of the page, resting on it, brings the chart in from below', () => {
  expect(wraps('bottom', 'chart', 800, 800)).toBe(true);
  expect(wraps('bottom', 'chart', 400, 800)).toBe(false);
  expect(wraps('top', 'chart', 800, 800)).toBe(false);
  expect(wraps('bottom', 'chart', 0, 0)).toBe(false);
  expect(wrapFrames()).toEqual({ enter: ['translateY(200%)', 'translateY(100%)'], leave: ['translateY(0)', 'translateY(-100%)'] });
});

test('a quick press on the bar at its top, page view: taken in before the end rule, it settles on the chart', () => {
  // the bar put the box at 0 and was let go before the box's scroll event: without the move taken in, the end rule kept
  // the page (start null -> rest) and glided back
  const rest = scrollRest('page', 984);
  expect(onEnd(rest, 0, 984).to).toBe('page');
  const taken = onScroll(rest, 0, 984);
  expect(onEnd(taken, 0, 984)).toEqual({ next: scrollRest('chart', 984), to: 'chart', move: false });
  // a press on the thumb that moved nothing stays where it was
  expect(onEnd(onScroll(rest, 984, 984), 984, 984).to).toBe('page');
});
