/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Account, Position } from '../../shared/model';
import { CHECK_SETS, behindAccounts, checkedOf, isLate } from './read-age';

// made-up accounts and positions only
const acct = (number: string, asOf: string): Account => ({ number, name: 'Made up ' + number, group: 'Other', asOf });
const pos = (account: string, symbol: string, asOf?: string): Position => ({ account, kind: 'position', symbol, description: '', fields: {}, ...(asOf ? { asOf } : {}) });

test('the check of a source is the newest checked time of its sets; none from an older script', () => {
  expect(checkedOf({ summary: '2026-12-08T10:00:00.000Z', positions: '2026-12-08T11:00:00.000Z', adp: '2026-12-01T00:00:00.000Z' }, CHECK_SETS.fidelity)).toBe('2026-12-08T11:00:00.000Z');
  expect(checkedOf({ summary: '2026-12-08T10:00:00.000Z' }, CHECK_SETS.adp)).toBeUndefined();
});

test('a check more than a day old is late: Friday 16:00 seen Saturday 17:00 yes, Saturday 15:00 no', () => {
  const fri = '2026-12-04T21:00:00.000Z';
  expect(isLate(fri, Date.parse('2026-12-05T22:00:00.000Z'))).toBe(true);
  expect(isLate(fri, Date.parse('2026-12-05T20:00:00.000Z'))).toBe(false);
  expect(isLate('junk', Date.now())).toBe(false);
});

test('an account whose positions were read more than a day before the newest read is behind; the others are not', () => {
  const now = '2026-12-08T15:00:00.000Z';
  const weeks = '2026-11-17T15:00:00.000Z';
  const hours = '2026-12-08T03:00:00.000Z';
  const ds = {
    builtAt: now,
    // A read now; B (another login) three weeks ago; C read this morning; D has no positions and an old account time;
    // E's positions come from a copy without times (say nothing)
    accounts: [acct('A1', now), acct('B2', weeks), acct('C3', hours), acct('D4', weeks), acct('E5', weeks)],
    positions: [pos('A1', 'AAA', now), pos('B2', 'BBB', weeks), pos('B2', 'CCC', weeks), pos('C3', 'DDD', hours), pos('E5', 'EEE')],
  };
  const behind = behindAccounts(ds);
  expect(Array.from(behind.keys())).toEqual(['B2', 'D4']);
  expect(behind.get('B2')).toBe(weeks);
});
