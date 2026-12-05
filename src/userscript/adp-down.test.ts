/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { DOWN_RETRY_MS, DOWN_SETTLE_MS, probe, clearDown, downFor, downNoticeDue, downSite, downUntil, nyOffsetHours, parseDown, sorryNext, withDown } from './adp-down';
import { LOGOFF_GAP_MS } from './adp-sync';

// the page of the owner's screenshot (2026-12-05), words as seen
const PAGE = "Sorry, we're down for maintenance.\nWe apologize for the inconvenience. We expect to be available after December 5, 2026 6:00 AM Eastern\n- Refresh -";

test('the time on the page in New York time: EST in winter', () => {
  expect(downUntil(PAGE)).toBe(Date.parse('2026-12-05T11:00:00Z'));
  expect(new Date(downUntil(PAGE)!).toISOString()).toBe('2026-12-05T11:00:00.000Z');
});

test('EDT in summer, and the days DST starts and ends', () => {
  expect(downUntil('We expect to be available after July 4, 2026 6:00 AM Eastern')).toBe(Date.parse('2026-07-04T10:00:00Z'));
  // 2026: DST from Sunday March 8 2:00 to Sunday November 1 2:00
  expect(nyOffsetHours(2026, 3, 7, 23)).toBe(-5);
  expect(nyOffsetHours(2026, 3, 8, 1)).toBe(-5);
  expect(nyOffsetHours(2026, 3, 8, 3)).toBe(-4);
  expect(nyOffsetHours(2026, 10, 31, 12)).toBe(-4);
  expect(nyOffsetHours(2026, 11, 1, 0)).toBe(-4);
  expect(nyOffsetHours(2026, 11, 1, 1)).toBe(-5); // the hour that comes twice: the later one
  expect(nyOffsetHours(2026, 11, 2, 6)).toBe(-5);
  expect(nyOffsetHours(2027, 3, 14, 6)).toBe(-4); // 2027: the second Sunday is March 14
  expect(nyOffsetHours(2027, 3, 13, 6)).toBe(-5);
});

test('PM, 12 AM and 12 PM, short months, extra spaces and line breaks', () => {
  expect(downUntil('available after December 5, 2026 6:30 PM Eastern')).toBe(Date.parse('2026-12-05T23:30:00Z'));
  expect(downUntil('available after Dec 6, 2026 12:00 AM Eastern')).toBe(Date.parse('2026-12-06T05:00:00Z'));
  expect(downUntil('available after Dec. 6, 2026 12:15 PM Eastern')).toBe(Date.parse('2026-12-06T17:15:00Z'));
  expect(downUntil('We expect to be   available\n after   December  5,  2026   6:00  AM   Eastern')).toBe(Date.parse('2026-12-05T11:00:00Z'));
  expect(downUntil('available after December 5, 2026 6:00 a.m. ET')).toBe(Date.parse('2026-12-05T11:00:00Z'));
});

test('no time, or a broken one: null', () => {
  expect(downUntil("Sorry, we're down for maintenance.")).toBeNull();
  expect(downUntil('')).toBeNull();
  expect(downUntil('available after Smarch 5, 2026 6:00 AM Eastern')).toBeNull();
  expect(downUntil('available after February 30, 2026 6:00 AM Eastern')).toBeNull();
  expect(downUntil('available after December 5, 2026 13:00 PM Eastern')).toBeNull();
  expect(downUntil('available after December 5, 2026 6:00 AM Pacific')).toBeNull(); // only Eastern is understood
});

test('which site: the Refresh link names it, else both', () => {
  expect(downSite(['https://mykplan.origin.adp.com/'])).toBe('mykplan');
  expect(downSite(['https://workforcenow.adp.com/'])).toBe('workforce');
  expect(downSite([])).toBe('both');
  expect(downSite(['https://www.adp.com/'])).toBe('both');
  expect(downSite(['https://mykplan.adp.com/', 'https://workforcenow.adp.com/'])).toBe('both');
});

test('the kept mark: per site, both for an unnamed site, cleared when the site works, held until the time plus 2 minutes', () => {
  const until = Date.parse('2026-12-05T11:00:00Z');
  const m = withDown({}, 'mykplan', until, true);
  expect(downFor(m, 'mykplan', until - 60_000)).toEqual({ until, known: true });
  expect(downFor(m, 'mykplan', until + DOWN_SETTLE_MS - 1)).not.toBeNull();
  expect(downFor(m, 'mykplan', until + DOWN_SETTLE_MS)).toBeNull();
  expect(downFor(m, 'workforce', until - 60_000)).toBeNull();
  const both = withDown({}, 'both', until, false);
  expect(downFor(both, 'workforce', until - 1)).not.toBeNull();
  expect(clearDown(both, 'mykplan')).toEqual({}); // the page did not say which: both go once one works
  expect(clearDown(withDown(m, 'workforce', until, true), 'mykplan')).toEqual({ workforce: { until, known: true } });
  expect(parseDown(JSON.parse(JSON.stringify(both)))).toEqual(both);
  expect(parseDown('junk')).toEqual({});
  expect(parseDown({ mykplan: { until: 'x', known: true } })).toEqual({});
});

test('one notice per maintenance window, not one per reload', () => {
  const until = Date.parse('2026-12-05T11:00:00Z');
  expect(downNoticeDue(null, 'mykplan', until)).toBe(true);
  expect(downNoticeDue({ site: 'mykplan', until }, 'mykplan', until)).toBe(false); // a reload of the same page
  expect(downNoticeDue({ site: 'mykplan', until }, 'mykplan', until + 3600_000)).toBe(true); // extended
  expect(downNoticeDue({ site: 'mykplan', until }, 'workforce', until)).toBe(true);
  expect(downNoticeDue({ site: 'both', until: null }, 'both', null)).toBe(false);
  expect(downNoticeDue('junk', 'both', null)).toBe(true);
});

test('before the time: wait until the time plus 2 minutes; after it: go, one try per 10 minutes', () => {
  const until = Date.parse('2026-12-05T11:00:00Z');
  const down = { until, known: true };
  const base = { down, loadedAt: until - 3600_000, leftAt: null };
  expect(sorryNext({ ...base, now: until - 60_000 })).toEqual({ next: 'wait', at: until + DOWN_SETTLE_MS });
  expect(sorryNext({ ...base, now: until })).toEqual({ next: 'wait', at: until + DOWN_SETTLE_MS });
  expect(sorryNext({ ...base, now: until + DOWN_SETTLE_MS })).toEqual({ next: 'go' }); // no ask, no 👀 needed
  // the page loaded right now with its time long past (still down after 6:00): no try a moment ago, so go once
  expect(sorryNext({ ...base, loadedAt: until + 3 * 3600_000, now: until + 3 * 3600_000 })).toEqual({ next: 'go' });
  // back on the page after a try 1 minute ago: the rest of the 10 minutes, never a tight loop
  const tried = until + DOWN_SETTLE_MS;
  expect(sorryNext({ ...base, leftAt: tried, now: tried + 60_000 })).toEqual({ next: 'wait', at: tried + LOGOFF_GAP_MS });
  expect(sorryNext({ ...base, leftAt: tried, now: tried + LOGOFF_GAP_MS })).toEqual({ next: 'go' });
  expect(DOWN_RETRY_MS).toBe(10 * 60 * 1000);
  // a try time from the future (a clock set back) does not block
  expect(sorryNext({ ...base, leftAt: until + 9 * 3600_000, now: until + DOWN_SETTLE_MS })).toEqual({ next: 'go' });
});

test('with no time on the page: a try every 10 minutes from the page load or the last try', () => {
  const t = Date.parse('2026-12-05T08:00:00Z');
  const down = { until: t + DOWN_RETRY_MS, known: false };
  const base = { down, loadedAt: t, leftAt: null };
  expect(sorryNext({ ...base, now: t + 1000 })).toEqual({ next: 'wait', at: t + DOWN_RETRY_MS });
  expect(sorryNext({ ...base, now: t + DOWN_RETRY_MS })).toEqual({ next: 'go' });
  expect(sorryNext({ ...base, loadedAt: t - 3600_000, leftAt: t, now: t + DOWN_RETRY_MS - 1 })).toEqual({ next: 'wait', at: t + DOWN_RETRY_MS });
  expect(sorryNext({ ...base, loadedAt: t - 3600_000, leftAt: t, now: t + DOWN_RETRY_MS })).toEqual({ next: 'go' });
});

test('the start page answers, does not respond in time, or fails at once', async () => {
  const seen: RequestInit[] = [];
  expect(await probe('https://mykplan.adp.com/', async (_u, init) => { seen.push(init!); return new Response(''); })).toBe('answer');
  expect(seen[0]!.mode).toBe('no-cors');
  expect(seen[0]!.method).toBeUndefined(); // a GET
  expect(await probe('https://mykplan.adp.com/', async () => { throw new TypeError('Failed to fetch'); })).toBe('error');
  const hang = (_u: string, init?: RequestInit) => new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
  expect(await probe('https://mykplan.adp.com/', hang, 20)).toBe('timeout');
});
