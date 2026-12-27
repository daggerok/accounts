/// <reference types="bun" />
/// <reference lib="esnext" />
import { describe, expect, test } from 'bun:test';
import { activePart, CHAIN, chainOf, easeOut, HOLD_MS, isLate, jumpKind, summarySwitchSlot, TAB_SCROLL_MS } from './page-chain';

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
  test('at the top the first part is on screen', () => expect(activePart([0, 900], false, false, 0)).toBe(0));
  test('the second part lights once its top reaches the line', () => {
    expect(activePart([-500, 400], false, true, 0)).toBe(0);
    expect(activePart([-900, 0], false, true, 0)).toBe(1);
    expect(activePart([-1200, -300], false, true, 0)).toBe(1);
    expect(activePart([-900, 0.6], false, true, 0)).toBe(1);
    expect(activePart([-900, 1.5], false, true, 0)).toBe(0);
  });
  test('the end of a scrolled page is the last part even when it is short', () => expect(activePart([-800, 200], true, true, 0)).toBe(1));
  test('a page that is not scrolled stays on the first part even when everything fits', () => expect(activePart([0, 300], true, false, 0)).toBe(0));
  test('scrolling back up gives the first part again', () => expect(activePart([-100, 700], false, true, 0)).toBe(0));
  test('no parts, no active part', () => expect(activePart([], true, true, 0)).toBe(-1));
  // tops as measured: a part 418 px high and the next gap of 24 px under it, a screen of 1070 px
  test('a part takes over before only a strip of the one above is left', () => {
    expect(activePart([-1600, -900, -458, 56], false, true, 1070)).toBe(3);
    expect(activePart([-900, 356], false, true, 1070)).toBe(1);
    expect(activePart([-900, 357], false, true, 1070)).toBe(0);
  });
  test('a short part put on the line by a click stays lit', () => {
    expect(activePart([-666, 0, 442], false, true, 1070)).toBe(1);
    expect(activePart([-666, -220, 222], false, true, 1070)).toBe(1);
    expect(activePart([-666, -221, 221], false, true, 1070)).toBe(2);
  });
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

describe('jumpKind: how the page gets to the part asked for', () => {
  const tab = { fresh: false, late: false, scrolled: true, still: false };
  test('a tab glides, from the top of the page too', () => {
    expect(jumpKind(tab)).toBe('glide');
    expect(jumpKind({ ...tab, scrolled: false })).toBe('glide');
  });
  test('an address the page opens on is stood on at once', () => expect(jumpKind({ ...tab, fresh: true, scrolled: false })).toBe('atOnce'));
  test('nothing glides under reduced motion', () => expect(jumpKind({ ...tab, still: true })).toBe('atOnce'));
  test('a part that comes late is stood on at once, but a reader who scrolls already stays', () => {
    expect(jumpKind({ ...tab, late: true, scrolled: false })).toBe('atOnce');
    expect(jumpKind({ ...tab, late: true })).toBe('stay');
    expect(jumpKind({ ...tab, late: true, still: true })).toBe('stay');
  });
  test('late: not among the parts drawn so far, while the page still opens', () => {
    expect(isLate('taxes', ['summary', 'metrics'], 100)).toBe(true);
    expect(isLate('metrics', ['summary', 'metrics'], 100)).toBe(false);
    expect(isLate('taxes', ['summary', 'metrics'], HOLD_MS)).toBe(false);
    expect(isLate('taxes', [], 100)).toBe(false);
  });
});
