/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { SESSION_LIVES_MAX, livesText, parseSessionLives, sessionAlive, sessionEnded } from './session-life';

const MIN = 60_000;

test('a lifetime is the minutes from the last activity to the timed-out page, counted once', () => {
  const start = parseSessionLives(null);
  expect(start).toEqual({ alive: null, lives: [] });
  const alive = sessionAlive(start, 1_000 * MIN);
  const ended = sessionEnded(alive, 1_022 * MIN + 20_000);
  expect(ended.minutes).toBe(22);
  expect(ended.next).toEqual({ alive: null, lives: [22] });
  // the same timed-out page loaded again: nothing new
  expect(sessionEnded(ended.next, 1_030 * MIN).minutes).toBeNull();
  // a later activity on the site moves the mark
  expect(sessionEnded(sessionAlive(ended.next, 2_000 * MIN), 2_021 * MIN).next.lives).toEqual([21, 22]);
});

test('only the last few are kept, newest first, and a broken store starts over', () => {
  let s = parseSessionLives(JSON.stringify({ alive: 0, lives: Array.from({ length: SESSION_LIVES_MAX }, () => 30) }));
  s = sessionEnded(s, 20 * MIN).next;
  expect(s.lives).toHaveLength(SESSION_LIVES_MAX);
  expect(s.lives[0]).toBe(20);
  expect(parseSessionLives('not json')).toEqual({ alive: null, lives: [] });
  expect(parseSessionLives({ alive: 'x', lives: [5, -1, 'y', 7] })).toEqual({ alive: null, lives: [5, 7] });
});

test('the audit line gives this lifetime and the shortest and longest of the kept ones', () => {
  expect(livesText(22, [22, 21, 23])).toBe('22 min after the last activity; last 3: 22, 21, 23 min (shortest 21, longest 23)');
  expect(livesText(null, [])).toBe('the last activity is not known (counted once per session)');
});
