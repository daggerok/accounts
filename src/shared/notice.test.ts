/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { NOTICE_CLICK_AWAY_MS, clickCloses, itemDots, NOTICE_MAX_AGE_MS, freshNotice, makeNotice, noticeAccent, pushNotice, type Notice } from './notice';

test('a notice is shown only while fresh and well formed', () => {
  const now = 5_000_000;
  expect(freshNotice(makeNotice('ok', 'read: 2 accounts', now - 1000), now)).toEqual({ at: now - 1000, level: 'ok', text: 'read: 2 accounts' });
  expect(freshNotice(makeNotice('error', 'sheets: 403', now), now)?.level).toBe('error');
  expect(freshNotice(makeNotice('ok', 'old', now - NOTICE_MAX_AGE_MS), now)).toBeNull();
  expect(freshNotice(makeNotice('ok', '', now), now)).toBeNull();
  expect(freshNotice(JSON.stringify({ at: now, level: 'warn', text: 'x' }), now)).toBeNull();
  expect(freshNotice('{', now)).toBeNull();
  expect(freshNotice(null, now)).toBeNull();
  expect(freshNotice(makeNotice('ok', 'x'.repeat(500), now), now)?.text).toHaveLength(300);
});

test('popups: newest last, no repeats, at most three', () => {
  const n = (at: number, text = `n${at}`): Notice => ({ at, level: 'ok', text });
  expect(pushNotice([n(1), n(2)], n(2)).map((x) => x.at)).toEqual([1, 2]);
  expect(pushNotice([n(1), n(2), n(3)], n(4)).map((x) => x.at)).toEqual([2, 3, 4]);
  expect(pushNotice([], n(5)).map((x) => x.at)).toEqual([5]);
  // the same words again: the new one takes the place of the one on screen
  expect(pushNotice([n(1, 'same'), n(2)], n(3, 'same')).map((x) => x.at)).toEqual([2, 3]);
  expect(pushNotice([{ at: 1, level: 'error', text: 'same' }], n(3, 'same')).map((x) => x.at)).toEqual([1, 3]);
});

test('a click elsewhere on the page closes a popup only after its first 2 seconds, a click inside never', () => {
  expect(clickCloses(false, NOTICE_CLICK_AWAY_MS)).toBe(true);
  expect(clickCloses(false, 60_000)).toBe(true);
  expect(clickCloses(false, NOTICE_CLICK_AWAY_MS - 1)).toBe(false); // the click that was already on its way
  expect(clickCloses(false, 0)).toBe(false);
  expect(clickCloses(true, 60_000)).toBe(false); // on the popup itself
});

test('a notice says whom it is about, kept through the bridge; the same words of another site are another notice', () => {
  const now = 5_000_000;
  const raw = makeNotice('error', 'x', now, 'adp');
  expect(freshNotice(raw, now)?.site).toBe('adp');
  expect(freshNotice(makeNotice('ok', 'x', now), now)?.site).toBeUndefined();
  expect(freshNotice(JSON.stringify({ at: now, level: 'ok', text: 'x', site: 'bank' }), now)?.site).toBeUndefined();
  const a = freshNotice(makeNotice('error', 'x', now, 'fidelity'), now)!;
  const b = freshNotice(raw, now)!;
  expect(pushNotice([a], b)).toHaveLength(2);
});

test('a problem of the source is an orange warning, ours a red error, a success the palette colour', () => {
  const now = 1_000_000;
  const warn = freshNotice(makeNotice('warning', 'Fidelity has a temporary problem on its side', now, 'fidelity'), now);
  expect(warn?.level).toBe('warning');
  expect(freshNotice(JSON.stringify({ at: now, level: 'info', text: 'x' }), now)).toBeNull();
  expect(['ok', 'warning', 'error'].map((l) => noticeAccent(l as Notice['level']))).toEqual(['var(--brand-ring)', 'var(--warn)', 'var(--loss)']);
});

test('itemDots: a dot per item only when two or more lines stand under the title', () => {
  expect([1, 2, 3, 5].map(itemDots)).toEqual([false, false, true, true]);
});
