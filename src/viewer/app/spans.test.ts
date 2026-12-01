/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { INCOME_SPANS, SPANS, asSpans, shownSpans, spanBounds, toggleSpan } from './spans';

test('chips on and off, always in the spans order; none on shows every span', () => {
  expect(toggleSpan(SPANS, 'MTD')).toEqual(['QTD', 'YTD', '1Y', 'All']);
  expect(toggleSpan(['All'], 'YTD')).toEqual(['YTD', 'All']);
  expect(toggleSpan(['YTD'], 'YTD')).toEqual([]);
  expect(shownSpans(['All', 'YTD'])).toEqual(['YTD', 'All']);
  expect(shownSpans([])).toEqual(SPANS.slice());
});

test('a card that offers some spans only: Income with MTD QTD YTD', () => {
  expect(toggleSpan(['YTD'], 'MTD', INCOME_SPANS)).toEqual(['MTD', 'YTD']);
  expect(shownSpans([], INCOME_SPANS)).toEqual(['MTD', 'QTD', 'YTD']);
  expect(asSpans(undefined, INCOME_SPANS)).toEqual(['MTD', 'QTD', 'YTD']);
  expect(asSpans(['All', 'QTD'], INCOME_SPANS)).toEqual(['QTD']);
});

test('a saved choice: unknown values dropped, nothing saved is every span', () => {
  expect(asSpans(['All', 'x', 'MTD'])).toEqual(['MTD', 'All']);
  expect(asSpans(undefined)).toEqual(SPANS.slice());
  expect(asSpans([])).toEqual([]);
});

test('the days of each span', () => {
  expect(spanBounds('MTD', '2026-12-01')).toEqual(['2026-12-01', '2026-12-31']);
  expect(spanBounds('QTD', '2026-11-15')).toEqual(['2026-10-01', '2026-12-31']);
  expect(spanBounds('YTD', '2026-12-01')).toEqual(['2026-01-01', '2026-12-31']);
  expect(spanBounds('1Y', '2026-12-01')).toEqual(['2025-12-02', '2026-12-01']);
  expect(spanBounds('1Y', '2028-02-29')).toEqual(['2027-03-01', '2028-02-29']);
  expect(spanBounds('All', '2026-12-01')).toEqual(['0000-01-01', '9999-12-31']);
});
