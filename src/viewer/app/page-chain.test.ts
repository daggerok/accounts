/// <reference types="bun" />
/// <reference lib="esnext" />
import { describe, expect, test } from 'bun:test';
import { CHAIN, chainTarget, edgesOf, touchStep, WHEEL0, wheelStep, type Edges, type Wheel } from './page-chain';

const both: Edges = { top: true, bottom: true };
const mid: Edges = { top: false, bottom: false };
const bottom: Edges = { top: false, bottom: true };
const top: Edges = { top: true, bottom: false };
const all = ['summary', 'categories', 'positions', 'closed'] as const;

describe('chainTarget', () => {
  test('the chain starts with Summary and Categories', () => expect(CHAIN).toEqual(['summary', 'categories']));
  test('down from the bottom of Summary leads to Categories, up from its top leads nowhere', () => {
    expect(chainTarget('summary', 'down', bottom, all)).toBe('categories');
    expect(chainTarget('summary', 'up', top, all)).toBeNull();
  });
  test('up from the top of Categories leads back to Summary, down from its bottom nowhere', () => {
    expect(chainTarget('categories', 'up', top, all)).toBe('summary');
    expect(chainTarget('categories', 'down', bottom, all)).toBeNull();
  });
  test('only at the edge', () => {
    expect(chainTarget('summary', 'down', mid, all)).toBeNull();
    expect(chainTarget('summary', 'down', top, all)).toBeNull();
    expect(chainTarget('categories', 'up', bottom, all)).toBeNull();
  });
  test('a page that fits touches both edges', () => {
    expect(chainTarget('summary', 'down', both, all)).toBe('categories');
    expect(chainTarget('categories', 'up', both, all)).toBe('summary');
  });
  test('a neighbour with no data and a page outside the chain are not led to', () => {
    expect(chainTarget('summary', 'down', bottom, ['summary', 'positions'])).toBeNull();
    expect(chainTarget('positions', 'down', both, all)).toBeNull();
  });
  test('a longer chain walks both ways', () => {
    const chain = ['summary', 'positions', 'categories'] as const;
    expect(chainTarget('positions', 'down', bottom, all, chain)).toBe('categories');
    expect(chainTarget('positions', 'up', top, all, chain)).toBe('summary');
  });
});

describe('edgesOf', () => {
  test('top, middle, bottom, and a page that fits', () => {
    expect(edgesOf(0, 500, 900)).toEqual({ top: true, bottom: false });
    expect(edgesOf(200, 500, 900)).toEqual({ top: false, bottom: false });
    expect(edgesOf(400, 500, 900)).toEqual({ top: false, bottom: true });
    expect(edgesOf(399.5, 500, 900)).toEqual({ top: false, bottom: true });
    expect(edgesOf(0, 500, 500)).toEqual({ top: true, bottom: true });
  });
});

describe('wheelStep', () => {
  const run = (events: Array<[number, number, Edges]>): Array<string | null> => {
    let w: Wheel = WHEEL0;
    return events.map(([t, d, e]) => { const r = wheelStep(w, t, d, e); w = r.wheel; return r.go; });
  };
  test('a fresh gesture at the bottom builds up to the push and leaves', () => {
    expect(run([[1000, 30, bottom], [1016, 30, bottom], [1032, 30, bottom]])).toEqual([null, null, 'down']);
  });
  test('a scroll that runs into the end does not carry on (its inertia is one gesture)', () => {
    expect(run([[0, 40, mid], [16, 40, mid], [32, 40, bottom], [48, 40, bottom], [64, 40, bottom], [80, 40, bottom]])).toEqual([null, null, null, null, null, null]);
  });
  test('after a pause the next push at the end leaves', () => {
    expect(run([[0, 40, mid], [16, 40, bottom], [500, 50, bottom], [516, 50, bottom]])).toEqual([null, null, null, 'down']);
  });
  test('up from the top; a page that fits leaves both ways', () => {
    expect(run([[1000, -50, top], [1016, -50, top]])).toEqual([null, 'up']);
    expect(run([[1000, 50, both], [1016, 50, both]])).toEqual([null, 'down']);
  });
  test('a small push does not leave and a push away from the edge does not count', () => {
    expect(run([[1000, 10, bottom], [1016, 10, bottom]])).toEqual([null, null]);
    expect(run([[1000, -50, bottom], [1016, -50, bottom]])).toEqual([null, null]);
  });
});

describe('touchStep', () => {
  test('a drag up the screen from the bottom leaves down, a drag down from the top leaves up', () => {
    expect(touchStep(500, 430, bottom)).toBe('down');
    expect(touchStep(300, 380, top)).toBe('up');
  });
  test('a short drag, or a drag that did not start at that edge, stays', () => {
    expect(touchStep(500, 470, bottom)).toBeNull();
    expect(touchStep(500, 430, top)).toBeNull();
    expect(touchStep(300, 380, bottom)).toBeNull();
  });
});
