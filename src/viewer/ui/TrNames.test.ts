/// <reference types="bun" />
/// <reference lib="esnext" />
// The TR column names: full in the columns window, short in the table header
import { expect, test } from 'bun:test';
import { trFullLabel, trLabel } from './TrHints';
import { filterColumns } from '../app/columns';

test('the full name spells total return out, the header name stays short', () => {
  expect(trFullLabel('All', 'pct')).toBe('All total return %');
  expect(trFullLabel('All', 'usd')).toBe('All total return $');
  expect(trFullLabel('YTD', 'pct')).toBe('YTD total return %');
  expect(trLabel('All', 'pct')).toBe('All TR %');
});

test('the columns filter finds a TR column by the short and by the full name', () => {
  const cols = [{ label: trLabel('All', 'pct'), full: trFullLabel('All', 'pct') }, { label: 'Price' }];
  expect(filterColumns(cols, 'TR')).toHaveLength(1);
  expect(filterColumns(cols, 'total return')).toHaveLength(1);
});
