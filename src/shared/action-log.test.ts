/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { ACTION_LOG_MAX, actionId, actionOfStatus, actionRows, agoText, inScope, parseActionLog, recordAction, type ActionEntry } from './action-log';

const e = (action: string, scope: string, at: number, result: ActionEntry['result'] = 'ok', details = ''): ActionEntry => ({ page: 'Fidelity', action, scope, result, details, at });

test('the same action replaces its older result; another action or scope stays', () => {
  let log = recordAction({}, e('transactions', 'fidelity:0001', 1));
  log = recordAction(log, e('transactions', 'fidelity:0002', 2));
  log = recordAction(log, e('transactions', 'fidelity:0001', 3, 'failed', 'HTTP 500'));
  log = recordAction(log, e('positions', 'fidelity', 4));
  expect(Object.keys(log).length).toBe(3);
  expect(log[actionId(e('transactions', 'fidelity:0001', 0))]).toEqual(e('transactions', 'fidelity:0001', 3, 'failed', 'HTTP 500'));
  // the key is the action and the scope: the same action on another page replaces it too, the page shown is the newest
  log = recordAction(log, { ...e('positions', 'fidelity', 5), page: 'Fidelity sign-in' });
  expect(actionRows(log).map((r) => `${r.page} ${r.action} ${r.at}`)).toEqual(['Fidelity sign-in positions 5', 'Fidelity transactions 3', 'Fidelity transactions 2']);
});

test('past the limit the oldest go; long details are cut', () => {
  let log = {};
  for (let i = 0; i < ACTION_LOG_MAX + 5; i += 1) log = recordAction(log, e(`a${i}`, '', i));
  const rows = actionRows(log);
  expect(rows.length).toBe(ACTION_LOG_MAX);
  expect(rows[rows.length - 1]!.at).toBe(5);
  expect(recordAction({}, e('x', '', 1, 'ok', 'y'.repeat(1000)))[actionId(e('x', '', 0))]!.details.length).toBe(400);
});

test('the stored log is read back, a broken entry dropped alone', () => {
  const log = recordAction({}, e('positions', '', 1));
  expect(parseActionLog(JSON.stringify(log))).toEqual(log);
  expect(parseActionLog(JSON.stringify({ ...log, bad: { page: 'x', result: 'maybe' } }))).toEqual(log);
  expect(parseActionLog('junk')).toEqual({});
  expect(parseActionLog(null)).toEqual({});
});

test('a panel line is an action with its result; a line still at work is none', () => {
  expect(actionOfStatus('pay statements: 4 years (1 statements read), W-2: 3 · 03:04 PM')).toEqual({ action: 'pay statements', result: 'ok', details: '4 years (1 statements read), W-2: 3' });
  expect(actionOfStatus('!pay statements: Failed to fetch')).toEqual({ action: 'pay statements', result: 'failed', details: 'Failed to fetch' });
  expect(actionOfStatus('~ADP Workforce says "Sign In Failed": going to its start page to sign in again…')).toBeNull();
  expect(actionOfStatus('~ADP Workforce says "Something went wrong" on its side: the page reloads at 03:20 PM and reads again (once in 10 minutes)')).toEqual({ action: 'ADP Workforce says "Something went wrong" on its side', result: 'warning', details: 'the page reloads at 03:20 PM and reads again (once in 10 minutes)' });
  expect(actionOfStatus('!transactions: 10 rows, 1 accounts failed · 10:01\n…0001: HTTP 500')).toEqual({ action: 'transactions', result: 'failed', details: '10 rows, 1 accounts failed\n…0001: HTTP 500' });
  expect(actionOfStatus('pay statements: reading the W-2 list…')).toBeNull();
  expect(actionOfStatus('sheets: positions written 10:01 AM')).toEqual({ action: 'sheets', result: 'ok', details: 'positions written' });
  expect(actionOfStatus('logged in')).toEqual({ action: 'logged in', result: 'ok', details: '' });
  expect(actionOfStatus('')).toBeNull();
});

test('how long ago: minutes:seconds, then hours, then days', () => {
  expect(agoText(7_000)).toBe('0:07');
  expect(agoText(12 * 60_000 + 40_000)).toBe('12:40');
  expect(agoText(59 * 60_000 + 59_000)).toBe('59:59');
  expect(agoText(3_600_000 + 4 * 60_000 + 5_000)).toBe('1:04:05');
  expect(agoText(2 * 86_400_000 + 3 * 3_600_000 + 4 * 60_000 + 5_000)).toBe('2d 3:04:05');
  expect(agoText(-5)).toBe('0:00');
});

test('the ticked boxes of the navbar pick the entries: a leaf when ticked, a source when any of its leaves is', () => {
  expect(inScope('fidelity:0001', [])).toBe(true);
  expect(inScope('adp:pay', [])).toBe(true);
  expect(inScope('fidelity:0001', ['fidelity:0001', 'adp:401k'])).toBe(true);
  expect(inScope('fidelity:0002', ['fidelity:0001', 'adp:401k'])).toBe(false);
  expect(inScope('fidelity', ['fidelity:0001'])).toBe(true);
  expect(inScope('fidelity', ['adp:401k'])).toBe(false);
  expect(inScope('adp', ['adp:401k'])).toBe(true);
  expect(inScope('adp:pay', ['adp:401k'])).toBe(false);
});
