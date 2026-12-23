/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { moreBelow } from './footer-fade';

test('the footer fades only while the page goes on under it', () => {
  expect(moreBelow(0, 600, 2000)).toBe(true);
  expect(moreBelow(1398, 600, 2000)).toBe(true);
  expect(moreBelow(1399.4, 600, 2000)).toBe(false);
  expect(moreBelow(1400, 600, 2000)).toBe(false);
  expect(moreBelow(0, 600, 600)).toBe(false);
});
