/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { SENT_MAX_MS, TRIP_MAX_MS, TRIP_STALE_MS, backNow, backToSummary, handAtLoad, freshTrip, pageName, tripFrom, tripOfPositions } from './trip';

const SUMMARY = 'https://digital.fidelity.com/ftgw/digital/portfolio/summary';

test('the way back: a Fidelity portfolio page other than Positions', () => {
  expect(tripFrom(SUMMARY)).toBe(SUMMARY);
  expect(tripFrom('https://digital.fidelity.com/ftgw/digital/portfolio/activity#x')).toBe('https://digital.fidelity.com/ftgw/digital/portfolio/activity#x');
  expect(tripFrom('https://digital.fidelity.com/ftgw/digital/portfolio/positions')).toBeNull();
  expect(tripFrom('https://digital.fidelity.com/ftgw/digital/portfolio/positions?a=1')).toBeNull();
  expect(tripFrom('https://example.com/ftgw/digital/portfolio/summary')).toBeNull();
  expect(tripFrom('not a url')).toBeNull();
});

test('a kept trip counts while fresh and well formed', () => {
  const now = 1_000_000_000;
  expect(freshTrip({ from: SUMMARY, at: now - 5_000 }, now)).toEqual({ from: SUMMARY, at: now - 5_000 });
  expect(freshTrip({ from: SUMMARY, at: now - TRIP_STALE_MS }, now)).toBeNull();
  expect(freshTrip({ from: SUMMARY, at: now + 1 }, now)).toBeNull();
  expect(freshTrip({ from: 'https://example.com/', at: now }, now)).toBeNull();
  expect(freshTrip(null, now)).toBeNull();
  expect(freshTrip('x', now)).toBeNull();
});

test('back after the read once nothing runs, or after 3 minutes anyway', () => {
  const trip = { from: SUMMARY, at: 0 };
  expect(backNow({ trip, now: 20_000, read: false, busy: false })).toBe(false);
  expect(backNow({ trip, now: 20_000, read: true, busy: true })).toBe(false);
  expect(backNow({ trip, now: 20_000, read: true, busy: false })).toBe(true);
  expect(backNow({ trip, now: TRIP_MAX_MS, read: false, busy: true })).toBe(true);
});

test('page name for the panel', () => {
  expect(pageName(SUMMARY)).toBe('summary');
  expect(pageName('https://digital.fidelity.com/')).toBe('portfolio');
});

test('after the script logged in, Positions goes on to the Summary; a kept trip wins', () => {
  const now = 1_000_000_000;
  expect(tripOfPositions(null, true, now)).toEqual({ from: SUMMARY, at: now });
  expect(tripOfPositions(null, false, now)).toBeNull();
  const activity = 'https://digital.fidelity.com/ftgw/digital/portfolio/activity';
  expect(tripOfPositions({ from: activity, at: now - 1000 }, true, now)).toEqual({ from: activity, at: now - 1000 });
});

test('a Positions page counts as opened by hand unless the script sent it there a moment ago', () => {
  const now = 1_000_000_000;
  expect(handAtLoad(null, now)).toBe(now);
  expect(handAtLoad({ at: now - 2000 }, now)).toBe(0);
  expect(handAtLoad({ at: now - SENT_MAX_MS }, now)).toBe(now); // an old mark: opened by hand later
  expect(handAtLoad({ at: now + 5000 }, now)).toBe(now); // a clock jump back
  expect(handAtLoad({ at: 'x' }, now)).toBe(now);
});

test('without a trip, Positions goes on to the Summary after a read unless it was used by hand in the last 10 minutes', () => {
  const now = 1_000_000_000;
  expect(backToSummary({ now, handAt: 0, read: true, busy: false })).toBe(true); // sent by the script
  expect(backToSummary({ now, handAt: 0, read: false, busy: false })).toBe(false); // nothing read yet
  expect(backToSummary({ now, handAt: 0, read: true, busy: true })).toBe(false); // the sheet write still runs
  expect(backToSummary({ now, handAt: now - 60_000, read: true, busy: false })).toBe(false); // opened by hand a minute ago
  expect(backToSummary({ now, handAt: now - TRIP_STALE_MS, read: true, busy: false })).toBe(true); // 10 minutes untouched
});
