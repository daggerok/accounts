/// <reference types="bun" />
/// <reference lib="esnext" />
// The period pills of the history cards, on made-up balances
import { expect, test } from 'bun:test';
import { PILL_PERIODS, coveredPills, periodFrom, shownPill } from './pill-periods';

const pt = (date: string, value = 1) => ({ date, value });

test('a year pill only when the history covers it, with a week of slack; the shorter ones always; none without points', () => {
  const short = PILL_PERIODS.filter((p) => !/^\d+y$/.test(p));
  expect(coveredPills([pt('2026-11-10'), pt('2026-12-21')])).toEqual(short);
  expect(coveredPills([pt('2025-12-28'), pt('2026-12-21')])).toEqual(PILL_PERIODS.filter((p) => !['2y', '3y', '5y'].includes(p)));
  expect(coveredPills([pt('2025-12-29'), pt('2026-12-21')])).not.toContain('1y');
  expect(coveredPills([pt('2021-01-04'), pt('2026-12-21')])).toEqual([...PILL_PERIODS]);
  expect(coveredPills([])).toEqual([]);
});

test('a period is counted from its base balance: Today from the one before the last, a younger history from its first', () => {
  const pts = [pt('2025-12-31'), pt('2026-12-10'), pt('2026-12-17'), pt('2026-12-18'), pt('2026-12-21')];
  expect(['today', '2d', '1w', 'ytd', '6m', 'all'].map((p) => periodFrom(pts, p as 'today'))).toEqual(['2026-12-18', '2026-12-17', '2026-12-10', '2025-12-31', '2025-12-31', '2025-12-31']);
  expect(periodFrom([], '1m')).toBe('');
});

test('the saved period stays while its pill is there, else All; nothing saved takes the default of the card', () => {
  const covered = coveredPills([pt('2026-11-10'), pt('2026-12-21')]);
  expect(shownPill(covered, '6m', '1m')).toBe('6m');
  expect(shownPill(covered, undefined, '1m')).toBe('1m');
  expect(shownPill(covered, undefined, '1y')).toBe('all');
  expect(shownPill(covered, '1y', '1y')).toBe('all');
  expect(shownPill(covered, 'x', '1m')).toBe('all');
});
