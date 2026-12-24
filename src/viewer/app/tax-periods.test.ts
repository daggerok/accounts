/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { TAX_SCALE, asScalePeriod, scaleCovered, scaleEnd, scaleOrder, scaleRange, shownScale } from './tax-periods';

const DAY = '2026-12-24';

test('the order of the day: MTD, QTD and YTD move with it, All is the last', () => {
  const start = (today: string) => scaleOrder(today.slice(0, 4), today).slice(0, 7).join(' ');
  expect(start('2026-12-01')).toBe('MTD 1W 2W 3W 1M 2M QTD');
  expect(start('2026-12-10')).toBe('1W MTD 2W 3W 1M 2M QTD');
  expect(start('2026-12-18')).toBe('1W 2W MTD 3W 1M 2M QTD');
  expect(start('2026-12-24')).toBe('1W 2W 3W MTD 1M 2M QTD');
  expect(start('2026-01-05')).toBe('MTD QTD YTD 1W 2W 3W 1M');
  expect(scaleOrder('2026', DAY).join(' ')).toBe('1W 2W 3W MTD 1M 2M QTD 1Q 6M 3Q YTD 1Y 2Y 3Y 5Y All');
  expect(TAX_SCALE.length).toBe(16);
});

test('the days of a period, both included', () => {
  const from = (p: (typeof TAX_SCALE)[number]) => scaleRange(p, '2026', DAY).from;
  expect([from('1W'), from('3W'), from('MTD'), from('1M'), from('1Q'), from('1Y'), from('All')]).toEqual(['2026-12-18', '2026-12-04', '2026-12-01', '2026-11-25', '2026-09-25', '2025-12-25', '']);
  expect(TAX_SCALE.every((p) => scaleRange(p, '2026', DAY).to === DAY)).toBe(true);
  // an earlier tax year ends on its December 31
  expect(scaleRange('YTD', '2025', DAY)).toEqual({ from: '2025-01-01', to: '2025-12-31' });
  expect(scaleRange('MTD', '2025', DAY).from).toBe('2025-12-01');
  expect(scaleRange('1W', '2025', DAY).from).toBe('2025-12-25');
  expect(scaleEnd('', DAY)).toBe(DAY);
});

test('a year period needs data from its first day, else All is shown', () => {
  expect(scaleCovered('2Y', '2025-01-01', '2026', DAY)).toBe(false); // needs 2024-12-25
  expect(scaleCovered('1Y', '2025-01-01', '2026', DAY)).toBe(true);
  expect(scaleCovered('1Y', null, '2026', DAY)).toBe(false);
  expect(scaleCovered('1W', null, '2026', DAY)).toBe(true);
  expect(shownScale('2Y', '2025-01-01', '2026', DAY)).toBe('All');
  expect(shownScale('1Y', '2025-01-01', '2026', DAY)).toBe('1Y');
});

test('a saved choice, the old switch moved over', () => {
  expect(['year', 'month', 'today', '3Q', 'week', undefined, 'toString', 5].map(asScalePeriod)).toEqual(['YTD', 'MTD', '1W', '3Q', 'YTD', 'YTD', 'YTD', 'YTD']);
});
