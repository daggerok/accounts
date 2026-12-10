/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { OPENED_BY_SCRIPT_MS, TAB_STUCK_MS, markOf, openedByScript, otherBeats, superseded, tabHeld } from './tab-registry';

const NOW = 1_800_000_000_000;
const MIN = 60_000;
const KEY = 'accounts.adpTabSeen';

test('markOf keeps only well formed fields', () => {
  expect(markOf(null)).toEqual({});
  expect(markOf('x')).toEqual({});
  expect(markOf({ page: 'p1', byScript: true, beats: { [KEY]: NOW, bad: 'x' }, other: 1 })).toEqual({ page: 'p1', byScript: true, beats: { [KEY]: NOW } });
});

test('otherBeats lists the beats of the mark in other pages only', () => {
  const tabs = {
    1: { page: 'me', beats: { [KEY]: NOW } },
    2: { page: 'frozen', beats: { [KEY]: NOW - 40 * MIN } },
    3: { page: 'workforce', beats: { 'accounts.workforceTabSeen': NOW } },
    4: null,
  };
  expect(otherBeats(tabs, KEY, 'me')).toEqual([NOW - 40 * MIN]);
  expect(otherBeats(null, KEY, 'me')).toEqual([]);
});

test('tabHeld: a tab frozen for 20 minutes still holds its site, one silent for longer than TAB_STUCK_MS does not', () => {
  expect(tabHeld([], NOW)).toBe(false);
  expect(tabHeld([NOW - 20 * MIN], NOW)).toBe(true); // the owner's case: Chrome froze it, the viewer must not open another
  expect(tabHeld([NOW - TAB_STUCK_MS - 1], NOW)).toBe(false);
  expect(tabHeld([NOW + TAB_STUCK_MS + 1], NOW)).toBe(false); // a clock from the future is no tab
});

test('openedByScript: decided on the first page of a tab, kept after', () => {
  const opened = NOW - 5_000;
  expect(openedByScript({ mark: {}, historyLength: 1, openedAt: opened, now: NOW })).toBe(true);
  // the owner's own tab: a long history, or no opening a moment ago
  expect(openedByScript({ mark: {}, historyLength: 6, openedAt: opened, now: NOW })).toBe(false);
  expect(openedByScript({ mark: {}, historyLength: 1, openedAt: NOW - OPENED_BY_SCRIPT_MS - 1, now: NOW })).toBe(false);
  // later pages of the tab keep the first answer, whatever the opener did since
  expect(openedByScript({ mark: { byScript: true }, historyLength: 9, openedAt: 0, now: NOW })).toBe(true);
  expect(openedByScript({ mark: { byScript: false }, historyLength: 1, openedAt: opened, now: NOW })).toBe(false);
});

test('superseded: only a woken tab of the script closes, and only while another tab of the site works', () => {
  const fresh = 150_000;
  const woke = { byScript: true, mine: NOW - 30 * MIN, now: NOW, fresh };
  expect(superseded({ ...woke, others: [NOW - 20_000] })).toBe(true);
  // the other tab is frozen too: nobody works, this one stays
  expect(superseded({ ...woke, others: [NOW - 25 * MIN] })).toBe(false);
  expect(superseded({ ...woke, others: [] })).toBe(false);
  // the owner's own tab never closes
  expect(superseded({ ...woke, byScript: false, others: [NOW - 20_000] })).toBe(false);
  // a tab that beats on time stays, even beside another live one
  expect(superseded({ ...woke, mine: NOW - MIN, others: [NOW - 20_000] })).toBe(false);
  // its first page with no earlier beat stays
  expect(superseded({ ...woke, mine: 0, others: [NOW - 20_000] })).toBe(false);
});
