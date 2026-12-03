/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { historyDue, nyDay, taxDue, txnsPlan } from './schedule';

const at = (iso: string) => new Date(iso);
const H = 60 * 60_000;
const ago = (now: Date, ms: number) => new Date(now.getTime() - ms).toISOString();

test('the New York day of a time', () => {
  expect(nyDay(at('2026-11-25T03:00:00Z'))).toBe('2026-11-24'); // 22:00 the evening before in New York
  expect(nyDay(at('2026-11-25T12:00:00Z'))).toBe('2026-11-25');
});

test('daily values and tax info: every 6 hours, at any hour of any day', () => {
  const sat = at('2026-11-28T08:00:00Z'); // a Saturday, 3:00 New York: no market hours anywhere
  expect(historyDue(undefined, sat)).toBe(true);
  expect(historyDue('not a date', sat)).toBe(true);
  expect(historyDue(ago(sat, 5 * H), sat)).toBe(false);
  expect(historyDue(ago(sat, 6 * H), sat)).toBe(true);
  expect(taxDue(ago(sat, 2 * H), sat)).toBe(false);
  expect(taxDue(ago(sat, 7 * H), sat)).toBe(true);
});

test('transactions: full every 6 hours, the last days every 10 minutes with 👀, a sync asked for at most every 10 minutes', () => {
  const now = at('2026-11-29T03:00:00Z'); // Saturday 22:00 New York
  expect(txnsPlan(undefined, undefined, now, false)).toBe('full');
  // 👀 reads every 10 minutes keep the last read fresh, the full one still comes after 6 hours of its own
  expect(txnsPlan(ago(now, 10 * 60_000), ago(now, 6 * H), now, true)).toBe('full');
  expect(txnsPlan(ago(now, 10 * 60_000), ago(now, 2 * H), now, true)).toBe('recent');
  expect(txnsPlan(ago(now, 5 * 60_000), ago(now, 2 * H), now, true)).toBeNull();
  expect(txnsPlan(ago(now, 30 * 60_000), ago(now, 2 * H), now, false)).toBeNull(); // no 👀
  // a sync the owner asked for: the ten days again, not more often than every 10 minutes
  expect(txnsPlan(ago(now, 30 * 60_000), ago(now, 2 * H), now, false, true)).toBe('full');
  expect(txnsPlan(ago(now, 5 * 60_000), ago(now, 2 * H), now, false, true)).toBeNull();
});
