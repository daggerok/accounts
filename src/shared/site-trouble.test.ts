/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { outageText, sourceSide } from './site-trouble';

test('the site\'s own outage banner is found in the page text, anything else is not', () => {
  const page = 'All accounts Positions\nOverview\n  Positions for some accounts are currently unavailable. We are urgently working to restore service.\nSymbol Last price';
  expect(outageText(page)).toBe('Positions for some accounts are currently unavailable.');
  expect(outageText('We are experiencing technical difficulties. Please try again later.')).toBe('We are experiencing technical difficulties.');
  expect(outageText('Symbol Description AAPL APPLE INC Last price $230.00 Dist. rate 0.4%')).toBeNull();
  expect(outageText('')).toBeNull();
  expect(outageText(`${'x'.repeat(300)} currently unavailable`)!.length).toBe(160);
});

test('a failed answer of the site or the network is the source side, a broken answer of ours is not', () => {
  expect(sourceSide(new Error('ofx 503'))).toBe(true);
  expect(sourceSide(new Error('screener.fidelity.com 429'))).toBe(true);
  expect(sourceSide(new TypeError('Failed to fetch'))).toBe(true);
  expect(sourceSide(new Error('timeout: https://example.invalid'))).toBe(true);
  expect(sourceSide(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }))).toBe(true);
  expect(sourceSide(new Error('ofx 404'))).toBe(false);
  expect(sourceSide(new Error('transactions: no data.transactions in the answer'))).toBe(false);
  expect(sourceSide(new Error('the answer named no account'))).toBe(false);
  expect(sourceSide('read 1500 rows')).toBe(false);
});
