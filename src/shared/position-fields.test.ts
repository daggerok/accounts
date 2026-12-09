/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { SHEET_FIELDS, sheetFields } from './position-fields';

test('sheetFields keeps only the keys the viewer reads', () => {
  expect(sheetFields({ volume: 10, meta_row_id: 7, bid_price: 1.5, display_icons: '[{"type":"E"}]', sector: 'Energy' })).toEqual({ volume: 10, bid_price: 1.5, sector: 'Energy' });
});

test('SHEET_FIELDS has 63 distinct names', () => {
  expect(SHEET_FIELDS.length).toBe(63);
  expect(new Set(SHEET_FIELDS).size).toBe(63);
});
