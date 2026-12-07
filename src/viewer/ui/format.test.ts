/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { clipNumber, clockTime, maskAccount, rate, readTime, shortUsd, signedUsdPct } from './format';

test('clipNumber copies only the value: no plus, minus, dollar sign or thousands comma', () => {
  expect(clipNumber(0.029, 'shares')).toBe('0.029');
  expect(clipNumber(-0.0291, 'shares')).toBe('0.029');
  expect(clipNumber(12, 'shares')).toBe('12');
  expect(clipNumber(1.01, 'usd')).toBe('1.01');
  expect(clipNumber(-39.7, 'usd')).toBe('39.70');
  expect(clipNumber(1234.5, 'usd')).toBe('1234.50');
  expect(clipNumber(0, 'usd')).toBe('0.00');
});

test('shortUsd prints thousands as K and a million and more as M', () => {
  expect(shortUsd(850000)).toBe('$850.0K');
  expect(shortUsd(1250000)).toBe('$1.25M');
  expect(shortUsd(1e6)).toBe('$1.00M');
  expect(shortUsd(999.5)).toBe('$999.50');
});

test('maskAccount keeps the last four of a made-up number', () => {
  expect(maskAccount('X12345678')).toBe('···5678');
  expect(maskAccount('123')).toBe('···123');
  expect(maskAccount('')).toBe('');
});

test('readTime and clockTime follow the app language, not the browser locale', () => {
  // noon UTC is the same day in every time zone from UTC-11 to UTC+11
  const at = '2026-12-12T12:00:00.000Z';
  expect(readTime(at, 'en')).toContain('Dec');
  expect(readTime(at, 'ru')).toContain('дек');
  expect(readTime(at, 'en')).toContain('12');
  expect(clockTime(at, 'en')).toMatch(/\d{2}:00/);
  expect(clockTime(at, 'ru')).toMatch(/^\d{2}:00$/);
});

test('signedUsdPct writes the $ and the % of a change', () => {
  expect(signedUsdPct(12.3, 1.25)).toBe('+$12.30 (+1.25%)');
  expect(signedUsdPct(-4, -0.5)).toBe('-$4.00 (-0.50%)');
  expect(signedUsdPct(undefined, null)).toBe('-- (--)');
});

test('rate prints a tax rate as written: no trailing zeros, three decimals at most', () => {
  expect([rate(0.22), rate(0.05525), rate(0), rate(0.0637), rate(0.17525), rate(null)]).toEqual(['22%', '5.525%', '0%', '6.37%', '17.525%', '--']);
});
