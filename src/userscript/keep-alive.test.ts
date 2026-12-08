/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { KEEP_ALIVE_DEFAULT_MS, KEEP_ALIVE_IN_USE_MS, KEEP_ALIVE_MAX_MS, KEEP_ALIVE_MIN_MS, keepAliveDue, keepAliveMs, keepAliveText, keepAliveUrl, viewerOpens } from './keep-alive';

const MIN = 60_000;

test('the period is the shortest measured lifetime minus 5 minutes, 10 minutes before anything is measured', () => {
  expect(keepAliveMs([])).toBe(KEEP_ALIVE_DEFAULT_MS);
  expect(KEEP_ALIVE_DEFAULT_MS).toBe(10 * MIN);
  // made-up lifetimes, newest first: the shortest one counts
  expect(keepAliveMs([22, 21, 23, 22])).toBe(16 * MIN);
  expect(keepAliveMs([31])).toBe(26 * MIN);
});

test('the period stays within 5 and 30 minutes', () => {
  expect(KEEP_ALIVE_MIN_MS).toBe(5 * MIN);
  expect(KEEP_ALIVE_MAX_MS).toBe(30 * MIN);
  expect(keepAliveMs([8])).toBe(5 * MIN); // 8 - 5 = 3, never under 5
  expect(keepAliveMs([10])).toBe(5 * MIN);
  expect(keepAliveMs([480])).toBe(30 * MIN); // a night of a sleeping computer
  // a Log Off right after a sign-in (0 to 4 minutes) is no idle timeout: left out
  expect(keepAliveMs([0, 2, 22])).toBe(17 * MIN);
  expect(keepAliveMs([0, 1])).toBe(KEEP_ALIVE_DEFAULT_MS);
  expect(keepAliveMs([Number.NaN, 22])).toBe(17 * MIN);
});

test('the audit row says the period and where it comes from', () => {
  expect(keepAliveText([])).toBe('every 10 min (no session lifetime measured yet)');
  expect(keepAliveText([22, 0, 24])).toBe('every 17 min (shortest of 2 measured sessions 22 min, minus 5)');
});

test('the page reloads once the period passed since its load, only with 👀 on, as the working tab, idle and unused', () => {
  const T = Date.parse('2026-12-07T15:00:00Z');
  const base = { watching: true, lead: true, busy: false, loadedAt: T, usedAt: 0, now: T + 17 * MIN, period: 17 * MIN };
  expect(keepAliveDue(base)).toBe(true);
  expect(keepAliveDue({ ...base, now: T + 17 * MIN - 1 })).toBe(false);
  expect(keepAliveDue({ ...base, watching: false })).toBe(false); // 👀 off: nothing changes
  expect(keepAliveDue({ ...base, lead: false })).toBe(false); // another mykplan tab works
  expect(keepAliveDue({ ...base, busy: true })).toBe(false); // a read or a part of days runs: after it
  // the owner clicked on the page a minute ago: it stays as it is until two minutes passed
  expect(keepAliveDue({ ...base, usedAt: base.now - MIN })).toBe(false);
  expect(keepAliveDue({ ...base, usedAt: base.now - KEEP_ALIVE_IN_USE_MS })).toBe(true);
  // a load time ahead of the clock (set back) never reloads in a loop
  expect(keepAliveDue({ ...base, loadedAt: base.now + MIN })).toBe(false);
});

test('one viewer opens a closed mykplan tab: the one seen last, or any once it is gone', () => {
  expect(viewerOpens({ id: 'a', at: 1 }, 'a')).toBe(true);
  expect(viewerOpens({ id: 'a', at: 1 }, 'b')).toBe(false);
  expect(viewerOpens(null, 'b')).toBe(true);
  expect(viewerOpens('junk', 'b')).toBe(true);
});

test('the mykplan keep-alive is a GET of the same address, a full load', () => {
  expect(keepAliveUrl('https://example.test/ParticipantSecure_Net/Home.aspx?x=1')).toBe('https://example.test/ParticipantSecure_Net/Home.aspx?x=1');
  expect(keepAliveUrl('https://example.test/ParticipantSecure_Net/Home.aspx#top')).toBe('https://example.test/ParticipantSecure_Net/Home.aspx');
});
