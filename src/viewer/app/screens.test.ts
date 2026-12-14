/// <reference types="bun" />
// The DRIPs screen (owner 2026-12-14): a dividend and DRIP $ above 0, the smallest DRIP $ first, the DRIP columns and the Dividend column it filters by turned on
import { expect, test } from 'bun:test';
import { DRIPS_COLUMNS, dripsScreen, screenApplied } from './screens';

test('the DRIPs screen filters, sorts and shows the DRIP columns, other hidden columns stay hidden', () => {
  const v = dripsScreen(['drip', 'dripUsd', 'dividendAmount', 'beta', 'dripMin']);
  expect(v.tab).toBe('positions');
  expect(v.filters).toEqual({ dividendAmount: '>0', dripUsd: '>0' });
  expect(v.sort).toEqual({ key: 'dripUsd', dir: 1 });
  expect(v.hidden).toEqual(['beta', 'dripMin']);
  expect(v.search).toBe('');
});

test('the DRIPs screen on an empty hidden list keeps it empty', () => {
  expect(dripsScreen([]).hidden).toEqual([]);
});

test('a screen counts as applied until a filter, the sort or its columns change by hand', () => {
  const screen = dripsScreen([]);
  const now = { ...screen, hidden: ['beta'] };
  expect(screenApplied(screen, now, DRIPS_COLUMNS)).toBe(true);
  expect(screenApplied(screen, { ...now, filters: { dividendAmount: '>0' } }, DRIPS_COLUMNS)).toBe(false);
  expect(screenApplied(screen, { ...now, sort: { key: 'dripUsd', dir: -1 } }, DRIPS_COLUMNS)).toBe(false);
  expect(screenApplied(screen, { ...now, hidden: ['dripUsd'] }, DRIPS_COLUMNS)).toBe(false);
  expect(screenApplied(screen, { ...now, tab: 'summary' }, DRIPS_COLUMNS)).toBe(false);
});
