/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { noticeOf, type Notice } from './notice';
import { NOTICE_LOG_MAX, detailWords, groupOfKind, kindLines, noticeKind, parseNoticeLog, recordNotice, titleWords } from './notice-log';
import { codeAsked, jobFailed, jobTrouble, positionsRead, transactionsRead } from './notice-words';

test('the kind of a notice: its site, level and first sentence; the job after the generic sheet line', () => {
  expect(noticeKind(noticeOf('error', jobFailed('positions', new Error('x')), 1, 'fidelity'))).toBe('fidelity:error:Failed positions update');
  // the same sentence on the site's side is another kind: orange, not red
  expect(noticeKind(noticeOf('warning', jobTrouble('positions', new Error('HTTP 503')), 1, 'fidelity'))).toBe('fidelity:warning:Failed positions update');
  expect(noticeKind(noticeOf('warning', codeAsked('ADP'), 1, 'adp'))).toBe('adp:warning:{site} asks for a one-time code');
  // every job saved to the sheet starts with "Google Sheets updated": the line under it tells the job
  const saved = noticeOf('ok', positionsRead(6, 120, true), 1, 'fidelity');
  expect(kindLines(saved)).toBe(2);
  expect(noticeKind(saved)).toBe('fidelity:ok:Google Sheets updated | Accounts: {n}');
  expect(noticeKind(noticeOf('ok', transactionsRead(10, 2, true), 1, 'fidelity'))).toBe('fidelity:ok:Google Sheets updated | New transactions: {n}');
  // the viewer's own: group app, also when it names a site; plain text: its first line
  expect(noticeKind(noticeOf('ok', [{ key: 'Updated on this page' }], 1, 'adp'), true)).toBe('app:ok:Updated on this page');
  expect(noticeKind({ at: 1, level: 'warning', text: 'Blocked\nmore' })).toBe('app:warning:Blocked');
  expect(groupOfKind('adp:ok:x')).toBe('adp');
  expect(groupOfKind('app:ok:x')).toBe('app');
  expect(groupOfKind('junk')).toBe('app');
});

test('the log keeps one notice a kind, the newest, and at most max kinds', () => {
  const a1 = noticeOf('error', jobFailed('betas', new Error('one')), 100, 'fidelity');
  const a2 = noticeOf('error', jobFailed('betas', new Error('two')), 200, 'fidelity');
  const b = noticeOf('warning', jobTrouble('betas', new Error('HTTP 503')), 150, 'fidelity');
  let log = recordNotice({}, a1);
  log = recordNotice(log, b);
  log = recordNotice(log, a2);
  expect(Object.keys(log).sort()).toEqual(['fidelity:error:Failed betas read', 'fidelity:warning:Failed betas read']);
  expect(log['fidelity:error:Failed betas read']!.at).toBe(200);
  // an older one arriving late does not replace the newer (and the log is the same object)
  expect(recordNotice(log, a1)).toBe(log);
  // the viewer's own go under app
  expect(Object.keys(recordNotice({}, noticeOf('ok', [{ key: 'Updated on this page' }], 1, 'fidelity'), true))).toEqual(['app:ok:Updated on this page']);
  // past max the oldest kinds go
  let many = {};
  for (let i = 0; i < 5; i++) many = recordNotice(many, { at: i, level: 'ok', text: `t${i}` }, false, 3);
  expect(Object.keys(many).sort()).toEqual(['app:ok:t2', 'app:ok:t3', 'app:ok:t4']);
});

test('a log read back: junk dropped, a notice only under its own kind', () => {
  const n = noticeOf('error', jobFailed('tax', new Error('x')), 5, 'fidelity');
  const kind = noticeKind(n);
  const log = { [kind]: n };
  expect(parseNoticeLog(JSON.stringify(log))).toEqual(log);
  expect(parseNoticeLog(log)).toEqual(log);
  expect(parseNoticeLog({ 'fidelity:ok:Something else': n, [kind]: { at: 'x' } })).toEqual({});
  expect(parseNoticeLog('{')).toEqual({});
  expect(parseNoticeLog(null)).toEqual({});
  expect(parseNoticeLog('[1]')).toEqual({});
  // the viewer's own kind of a notice that names a site is accepted too
  const own = noticeOf('ok', [{ key: 'Updated on this page' }], 5, 'fidelity');
  expect(Object.keys(parseNoticeLog({ 'app:ok:Updated on this page': own }))).toEqual(['app:ok:Updated on this page']);
  const big: Record<string, Notice> = {};
  for (let i = 0; i < NOTICE_LOG_MAX + 5; i++) { const x: Notice = { at: i, level: 'ok', text: `t${i}` }; big[noticeKind(x)] = x; }
  expect(Object.keys(parseNoticeLog(big)).length).toBe(NOTICE_LOG_MAX);
});

test('the title of a kind hides the values of one notice, the lines under it carry them', () => {
  const saved = noticeOf('ok', positionsRead(6, 120, true), 1, 'fidelity');
  expect(titleWords(saved)).toEqual([{ key: 'Google Sheets updated' }, { key: 'Accounts: {n}', params: { n: '…' } }]);
  expect(detailWords(saved)).toEqual([{ key: 'Accounts: {n}', params: { n: 6 } }, { key: 'Positions: {n}', params: { n: 120 } }]);
  // the site stays in the title, a line with only the site is not said twice
  const code = noticeOf('warning', codeAsked('Fidelity'), 1, 'fidelity');
  expect(titleWords(code)).toEqual([{ key: '{site} asks for a one-time code', params: { site: 'Fidelity' } }]);
  expect(detailWords(code)).toEqual([{ key: 'Type it there: reading starts after the login' }]);
  expect(titleWords({ at: 1, level: 'ok', text: 'plain' })).toBeNull();
  expect(detailWords({ at: 1, level: 'ok', text: 'plain' })).toEqual([]);
});
