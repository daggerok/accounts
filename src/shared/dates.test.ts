/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { addDays, addMonths, clock, isoFromUs, localToday, nyDay, two } from './dates';

test('addMonths clamps the day to the month length', () => {
  expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
  expect(addMonths('2024-02-29', -12)).toBe('2023-02-28');
  expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
});

test('addDays crosses month and year borders', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
});

test('the New York day of a time', () => {
  expect(nyDay(new Date('2026-11-25T03:00:00Z'))).toBe('2026-11-24'); // 22:00 the evening before in New York
  expect(nyDay(new Date('2026-11-25T12:00:00Z'))).toBe('2026-11-25');
});

test('two digits at least', () => {
  expect(two(7)).toBe('07');
  expect(two(12)).toBe('12');
  expect(two(0)).toBe('00');
});

test('a US day as an ISO day; anything else is none', () => {
  expect(isoFromUs('10/9/2026')).toBe('2026-10-09');
  expect(isoFromUs('01/02/2026')).toBe('2026-01-02');
  expect(isoFromUs('2026-01-02')).toBe('');
  expect(isoFromUs('10/9/26')).toBe('');
  expect(isoFromUs(' 10/9/2026')).toBe('');
  expect(isoFromUs(null)).toBe('');
  expect(isoFromUs(undefined)).toBe('');
});

test('localToday is the date in local time, not UTC', () => {
  expect(localToday(new Date(2026, 10, 30, 21, 30))).toBe('2026-11-30');
  expect(localToday(new Date(2026, 0, 5, 0, 10))).toBe('2026-01-05');
});

test('clock is the local hh:mm of a moment', () => {
  const at = new Date(2026, 0, 5, 9, 7).getTime();
  expect(clock(at)).toBe(new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  expect(clock(at)).toMatch(/0?9.07/);
});
