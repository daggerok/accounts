/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { moreBelow, scrolledUnder } from './footer-fade';

test('the footer fades only while the page goes on under it', () => {
  expect(moreBelow(0, 600, 2000)).toBe(true);
  expect(moreBelow(1398, 600, 2000)).toBe(true);
  expect(moreBelow(1399.4, 600, 2000)).toBe(false);
  expect(moreBelow(1400, 600, 2000)).toBe(false);
  expect(moreBelow(0, 600, 600)).toBe(false);
});

test('the tabs panel fades only once the page is scrolled under it', () => {
  expect(scrolledUnder(0)).toBe(false);
  expect(scrolledUnder(1)).toBe(false);
  expect(scrolledUnder(2)).toBe(true);
});
