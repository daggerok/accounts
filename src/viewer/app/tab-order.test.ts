/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { SCREENS_ORDER, mergeOrder, tabOrder } from './tab-order';

test('🔍 stands between the first two tabs and merge right after Positions', () => {
  const tabs = ['summary', 'positions', 'activity', 'watchlists'];
  const row = tabs.map((tab, i) => ({ tab, at: tabOrder(i) }))
    .concat([{ tab: '🔍', at: SCREENS_ORDER }, { tab: 'merge', at: mergeOrder(tabs.indexOf('positions')) }])
    .sort((a, b) => a.at - b.at).map((x) => x.tab);
  expect(row).toEqual(['summary', '🔍', 'positions', 'merge', 'activity', 'watchlists']);
});

test('merge follows Positions wherever it stands, and no two things share a place', () => {
  const tabs = ['summary', 'activity', 'positions', 'taxes'];
  const places = tabs.map((_, i) => tabOrder(i)).concat([SCREENS_ORDER, mergeOrder(2)]);
  expect(new Set(places).size).toBe(places.length);
  expect(mergeOrder(2)).toBe(tabOrder(2) + 1);
  expect(mergeOrder(2)).toBeLessThan(tabOrder(3));
});
