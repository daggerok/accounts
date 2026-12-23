/// <reference types="bun" />
/// <reference lib="esnext" />
import { describe, expect, test } from 'bun:test';
import { activePart, CHAIN, chainOf, easeOut, summarySwitchSlot, TAB_SCROLL_MS } from './page-chain';

describe('chainOf', () => {
  test('the chain is Summary, Metrics, Categories, Growth, Top dividend stocks, Dividends, Calendar and Taxes', () => expect(CHAIN).toEqual(['summary', 'metrics', 'categories', 'growth', 'rating', 'dividends', 'calendar', 'taxes']));
  test('keeps the parts that have data, in the order of the chain', () => {
    expect(chainOf(['categories', 'positions', 'summary'])).toEqual(['summary', 'categories']);
    expect(chainOf(['summary', 'positions'])).toEqual(['summary']);
    expect(chainOf(['taxes', 'positions', 'calendar', 'growth', 'summary', 'dividends'])).toEqual(['summary', 'growth', 'dividends', 'calendar', 'taxes']);
    expect(chainOf(['rating', 'dividends', 'growth', 'summary'])).toEqual(['summary', 'growth', 'rating', 'dividends']);
    expect(chainOf(['categories', 'metrics', 'summary', 'dip'])).toEqual(['summary', 'metrics', 'categories']);
    expect(chainOf(['positions'])).toEqual([]);
  });
});

describe('activePart', () => {
  test('at the top the first part is on screen', () => expect(activePart([0, 900], false, false)).toBe(0));
  test('the second part lights once its top reaches the line', () => {
    expect(activePart([-500, 400], false, true)).toBe(0);
    expect(activePart([-900, 0], false, true)).toBe(1);
    expect(activePart([-1200, -300], false, true)).toBe(1);
    expect(activePart([-900, 0.6], false, true)).toBe(1);
    expect(activePart([-900, 1.5], false, true)).toBe(0);
  });
  test('the end of a scrolled page is the last part even when it is short', () => expect(activePart([-800, 200], true, true)).toBe(1));
  test('a page that is not scrolled stays on the first part even when everything fits', () => expect(activePart([0, 300], true, false)).toBe(0));
  test('scrolling back up gives the first part again', () => expect(activePart([-100, 700], false, true)).toBe(0));
  test('no parts, no active part', () => expect(activePart([], true, true)).toBe(-1));
});

describe('tab scroll', () => {
  test('is very fast', () => expect(TAB_SCROLL_MS).toBeLessThanOrEqual(200));
  test('eases out from 0 to 1 and never leaves that range', () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(0.5)).toBeGreaterThan(0.5);
    expect(easeOut(-3)).toBe(0);
    expect(easeOut(9)).toBe(1);
  });
});

describe('summarySwitchSlot', () => {
  const visible = ['summary', 'metrics', 'taxes', 'positions'] as const;
  test('shown with Summary', () => expect(summarySwitchSlot('summary', visible)).toBe('shown'));
  test('its place is held on every other part of the one page, so the panel keeps its height while it scrolls', () => {
    expect(summarySwitchSlot('metrics', visible)).toBe('held');
    expect(summarySwitchSlot('taxes', visible)).toBe('held');
  });
  test('no place off the one page, or on a page with no Summary above it', () => {
    expect(summarySwitchSlot('positions', visible)).toBe('none');
    expect(summarySwitchSlot('metrics', ['metrics', 'taxes'])).toBe('none');
    expect(summarySwitchSlot(null, visible)).toBe('none');
  });
});
