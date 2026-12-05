/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { ENTRY_FRESH_MS, isMykplanRoot, toPositions } from './entry';

const now = Date.parse('2026-12-05T12:00:00Z');

test('a Fidelity tab opened at Summary a moment ago goes on to Positions once it is signed in', () => {
  const opened = now - 60_000;
  expect(toPositions({ onPositions: false, reachedAt: 0, openedAt: opened, now })).toBe(true);
  // after a sign-in that took a while, still within the window
  expect(toPositions({ onPositions: false, reachedAt: 0, openedAt: now - ENTRY_FRESH_MS + 1000, now })).toBe(true);
  // already on Positions: nothing to do
  expect(toPositions({ onPositions: true, reachedAt: 0, openedAt: opened, now })).toBe(false);
});

test('Summary stays: the owner\'s own visit, an old opening, or the tab was on Positions since it opened', () => {
  expect(toPositions({ onPositions: false, reachedAt: 0, openedAt: 0, now })).toBe(false); // never opened by us
  expect(toPositions({ onPositions: false, reachedAt: 0, openedAt: now - ENTRY_FRESH_MS, now })).toBe(false);
  expect(toPositions({ onPositions: false, reachedAt: now - 30_000, openedAt: now - 60_000, now })).toBe(false); // read, then Summary by hand
  // the viewer opened the same tab again later: on to Positions again
  expect(toPositions({ onPositions: false, reachedAt: now - 120_000, openedAt: now - 60_000, now })).toBe(true);
  expect(toPositions({ onPositions: false, reachedAt: 0, openedAt: now + 60_000, now })).toBe(false); // a clock set back
});

test('mykplan\'s start page is only the root address', () => {
  expect(isMykplanRoot('/')).toBe(true);
  expect(isMykplanRoot('/ParticipantSecure_Net/participant/Home')).toBe(false);
  expect(isMykplanRoot('/ParticipantNonSecure_Net/ISIlogout.html')).toBe(false);
});
