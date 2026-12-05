/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { SSO_GAP_MS, SSO_WAIT_MS, nextRound, ownerNoticeDue, ssoRoundOf, workforceSigninNext, type SsoRound } from './workforce-signin';

const T = 1_800_000_000_000;
const MIN = 60_000;

test('nothing wanted: the sign-in page waits for the owner as before, nothing is asked', () => {
  expect(workforceSigninNext({ wanted: false, round: null, mykplanAt: 0, now: T })).toBe('idle');
  // a mykplan sign-in alone is no reason to leave the page
  expect(workforceSigninNext({ wanted: false, round: null, mykplanAt: T - MIN, now: T })).toBe('idle');
});

test('a read wanted: mykplan is asked to sign in, then the tab waits for it', () => {
  expect(workforceSigninNext({ wanted: true, round: null, mykplanAt: 0, now: T })).toBe('ask');
  const round = nextRound(null, 'ask', T);
  expect(round).toEqual({ askedAt: T, wentAt: 0, told: 0 });
  // asked, not signed in since: wait (a reload of the page keeps waiting on the same round, no second ask)
  expect(workforceSigninNext({ wanted: true, round, mykplanAt: 0, now: T + 5000 })).toBe('wait');
  expect(workforceSigninNext({ wanted: false, round, mykplanAt: 0, now: T + 5 * MIN })).toBe('wait');
});

test('mykplan signed in before the wait began does not count; after it, the tab goes to the Workforce start page', () => {
  const round: SsoRound = { askedAt: T, wentAt: 0, told: 0 };
  // the sign-in that opened this Workforce tab came before the ask: it did not carry over, so it is not waited for
  expect(workforceSigninNext({ wanted: true, round, mykplanAt: T - 2000, now: T + 1000 })).toBe('wait');
  expect(workforceSigninNext({ wanted: true, round, mykplanAt: T, now: T + 1000 })).toBe('wait');
  expect(workforceSigninNext({ wanted: true, round, mykplanAt: T + 1, now: T + 1000 })).toBe('go');
  // also when the owner typed a one-time code there and it took a while
  expect(workforceSigninNext({ wanted: false, round, mykplanAt: T + 20 * MIN, now: T + 20 * MIN + 1 })).toBe('go');
  expect(nextRound(round, 'go', T + 3 * MIN)).toEqual({ askedAt: T, wentAt: T + 3 * MIN, told: 0 });
});

test('the form again within 10 minutes after the tab went: stop and wait for the owner, one round per 10 minutes', () => {
  const went: SsoRound = { askedAt: T, wentAt: T + MIN, told: 0 };
  expect(workforceSigninNext({ wanted: true, round: went, mykplanAt: T + MIN - 1, now: T + MIN + 5000 })).toBe('owner');
  // still the owner's even when mykplan signs in again meanwhile, and a new ask of the viewer does not start a round
  expect(workforceSigninNext({ wanted: true, round: went, mykplanAt: T + 9 * MIN, now: T + MIN + SSO_GAP_MS - 1 })).toBe('owner');
  // 10 minutes after the tab went: a new round when a read is wanted, otherwise the page just waits
  expect(workforceSigninNext({ wanted: true, round: went, mykplanAt: T + 9 * MIN, now: T + MIN + SSO_GAP_MS })).toBe('ask');
  expect(workforceSigninNext({ wanted: false, round: went, mykplanAt: T + 9 * MIN, now: T + MIN + SSO_GAP_MS })).toBe('idle');
  // the new round keeps the time it went last, and waits for a sign-in after its own ask
  const again = nextRound(went, 'ask', T + 20 * MIN)!;
  expect(again).toEqual({ askedAt: T + 20 * MIN, wentAt: T + MIN, told: 0 });
  expect(workforceSigninNext({ wanted: false, round: again, mykplanAt: T + 9 * MIN, now: T + 21 * MIN })).toBe('wait');
});

test('a round that waited too long, or times from the future, start over', () => {
  const stale: SsoRound = { askedAt: T, wentAt: 0, told: 0 };
  expect(workforceSigninNext({ wanted: true, round: stale, mykplanAt: T + 1, now: T + SSO_WAIT_MS })).toBe('ask');
  expect(workforceSigninNext({ wanted: false, round: stale, mykplanAt: 0, now: T + SSO_WAIT_MS })).toBe('idle');
  // a clock that went back: a mark ahead of now holds nothing
  expect(workforceSigninNext({ wanted: true, round: { askedAt: 0, wentAt: T + MIN, told: 0 }, mykplanAt: 0, now: T })).toBe('ask');
});

test('the owner is told once per round', () => {
  expect(ownerNoticeDue(null)).toBe(false);
  expect(ownerNoticeDue({ askedAt: T, wentAt: 0, told: 0 })).toBe(false);
  expect(ownerNoticeDue({ askedAt: T, wentAt: T + MIN, told: 0 })).toBe(true);
  expect(ownerNoticeDue({ askedAt: T, wentAt: T + MIN, told: T + MIN })).toBe(false);
  // the next round that went is told again
  expect(ownerNoticeDue({ askedAt: T + 20 * MIN, wentAt: T + 21 * MIN, told: T + MIN })).toBe(true);
});

test('a round read back from storage', () => {
  expect(ssoRoundOf(null)).toBeNull();
  expect(ssoRoundOf('x')).toBeNull();
  expect(ssoRoundOf({})).toBeNull();
  expect(ssoRoundOf({ askedAt: T, wentAt: 'no', told: -1 })).toEqual({ askedAt: T, wentAt: 0, told: 0 });
  expect(ssoRoundOf({ askedAt: T, wentAt: T + 1, told: T + 1 })).toEqual({ askedAt: T, wentAt: T + 1, told: T + 1 });
});
