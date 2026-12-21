/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { mergeOrder, screensOrder, tabOrder } from './tab-order';

const row = (tabs: string[]) => {
  const p = tabs.indexOf('positions');
  return tabs.map((tab, i) => ({ tab, at: tabOrder(i) }))
    .concat([{ tab: '🔍', at: screensOrder(p) }, { tab: 'merge', at: mergeOrder(p) }])
    .sort((a, b) => a.at - b.at).map((x) => x.tab);
};

test('🔍 stands right before Positions, not before Categories, and merge right after Positions', () => {
  expect(row(['summary', 'categories', 'positions', 'activity'])).toEqual(['summary', 'categories', '🔍', 'positions', 'merge', 'activity']);
  expect(row(['summary', 'positions', 'activity', 'watchlists'])).toEqual(['summary', '🔍', 'positions', 'merge', 'activity', 'watchlists']);
});

test('no two things share a place wherever Positions stands', () => {
  for (const tabs of [['summary', 'activity', 'positions', 'taxes'], ['summary', 'categories', 'positions', 'taxes']]) {
    const p = tabs.indexOf('positions');
    const places = tabs.map((_, i) => tabOrder(i)).concat([screensOrder(p), mergeOrder(p)]);
    expect(new Set(places).size).toBe(places.length);
    expect(screensOrder(p)).toBe(tabOrder(p) - 1);
  }
});
