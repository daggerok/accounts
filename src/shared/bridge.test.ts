/// <reference types="bun" />
/// <reference lib="esnext" />
// The viewer <-> userscript protocol (review TS1): every type goes through and comes back the same, a wrong shape is
// dropped. Made-up values only
import { expect, test } from 'bun:test';
import { parseLogins, readScriptMessage, readViewerMessage, scriptMessage, type ScriptMessage, type ViewerMessage } from './bridge';
import { makeNotice } from './notice';

const AT = 1_700_000_000_000;

test('every script message round-trips through its JSON text', () => {
  const all: ScriptMessage[] = [
    { type: 'accounts:run', payload: { status: 'done', at: AT, accounts: 2, positions: 30, message: 'As of Jan-02-2026' } },
    { type: 'accounts:contract', payload: { at: '2026-01-02T10:00:00.000Z', checked: ['grid.api'], findings: [{ id: 'grid.api', level: 'error', problem: 'no grid' }] } },
    { type: 'accounts:watch', payload: { on: true, chosen: false } },
    { type: 'accounts:notify', payload: { on: true } },
    { type: 'accounts:panel', payload: { open: false } },
    { type: 'accounts:login', payload: { saved: true } },
    { type: 'accounts:logins', payload: { fidelity: { saved: true, user: 'ab***', auto: false, refused: false }, adp: { saved: false, user: null, auto: true, refused: true } } },
    { type: 'accounts:sheet-pin', payload: { waiting: 'ask', tail: '…abcdef' } },
    { type: 'accounts:sheet-pin', payload: { waiting: null } },
    { type: 'accounts:notice', payload: { at: AT, level: 'ok', text: 'read: 2 accounts', site: 'fidelity' } },
    { type: 'accounts:notice-log', payload: {} },
    { type: 'accounts:action-log', payload: {} },
    { type: 'accounts:sheets', payload: { at: AT, sets: ['positions'] } },
    { type: 'accounts:token-rejected', payload: [AT] },
  ];
  all.forEach((m) => {
    const sent = scriptMessage(m.type, m.payload as never);
    expect(typeof sent.json).toBe('string');
    expect(readScriptMessage(sent)).toEqual(m);
  });
  // the notice as the script keeps it in its storage and forwards it as is
  expect(readScriptMessage({ type: 'accounts:notice', json: makeNotice('warning', 'x', AT, 'adp') })).toEqual({ type: 'accounts:notice', payload: { at: AT, level: 'warning', text: 'x', site: 'adp' } });
});

test('a wrong script message is dropped', () => {
  [
    null, 'accounts:run', 5, [],
    { type: 'accounts:run' }, // no JSON text
    { type: 'accounts:run', json: { status: 'done', at: AT } }, // an object, not its text
    { type: 'accounts:run', json: '{' },
    { type: 'accounts:run', json: JSON.stringify({ status: 'done' }) }, // no time
    { type: 'accounts:run', json: JSON.stringify({ status: 1, at: AT }) },
    { type: 'accounts:contract', json: JSON.stringify({ at: 'x' }) }, // no findings
    { type: 'accounts:watch', json: 'null' },
    { type: 'accounts:notify', json: '[]' },
    { type: 'accounts:login', json: '"yes"' },
    { type: 'accounts:logins', json: 'nope' },
    { type: 'accounts:notice', json: JSON.stringify({ at: AT, level: 'info', text: 'x' }) },
    { type: 'accounts:sheets', json: JSON.stringify({ at: AT, sets: ['nothing-known'] }) },
    { type: 'accounts:token-rejected', json: '["x"]' },
    { type: 'accounts:other', json: '{}' },
    { type: 'toString', json: '{}' },
  ].forEach((data) => expect(readScriptMessage(data)).toBeNull());
});

test('script payloads are cleaned on the way in', () => {
  // the whole spreadsheet id never shows, even if a longer value came; anything else is "not waiting"
  expect(readScriptMessage({ type: 'accounts:sheet-pin', json: JSON.stringify({ waiting: 'declined', tail: 'made-up-whole-id-123456' }) })).toEqual({ type: 'accounts:sheet-pin', payload: { waiting: 'declined', tail: '-123456' } });
  expect(readScriptMessage({ type: 'accounts:sheet-pin', json: JSON.stringify({ waiting: 'maybe', tail: 'x' }) })).toEqual({ type: 'accounts:sheet-pin', payload: { waiting: null } });
  // switches are booleans whatever came
  expect(readScriptMessage({ type: 'accounts:watch', json: JSON.stringify({ on: 1 }) })).toEqual({ type: 'accounts:watch', payload: { on: true, chosen: false } });
  // a log that does not parse is an empty one
  expect(readScriptMessage({ type: 'accounts:notice-log', json: '{' })).toEqual({ type: 'accounts:notice-log', payload: {} });
});

test('the logins as the script posts them', () => {
  expect(parseLogins(JSON.stringify({ fidelity: { saved: true, user: 'ab***', auto: false, refused: false }, adp: { saved: false, user: null, auto: true, refused: true } }))).toEqual({
    fidelity: { saved: true, user: 'ab***', auto: false, refused: false },
    adp: { saved: false, user: null, auto: true, refused: true },
  });
  expect(parseLogins('{"other":1}')).toEqual({});
  expect(parseLogins('nope')).toBeNull();
});

test('every viewer message round-trips', () => {
  const all: ViewerMessage[] = [
    { type: 'accounts:hello' },
    { type: 'accounts:request' },
    { type: 'accounts:forget' },
    { type: 'accounts:notice-log-clear' },
    { type: 'accounts:command', mode: 'sync' },
    { type: 'accounts:google', json: JSON.stringify({ token: 'made-up', expiresAt: AT, spreadsheetId: 'made-up-id' }) },
    { type: 'accounts:opened', site: 'fidelity' },
    { type: 'accounts:opened', site: 'adp' },
    { type: 'accounts:watch-set', on: true },
    { type: 'accounts:notify-set', on: false },
    { type: 'accounts:panel-set', on: true },
    { type: 'accounts:lang', lang: 'ru' },
    { type: 'accounts:login-set', site: 'adp', user: 'made-up-user', pass: 'made-up-pass' },
    { type: 'accounts:login-forget', site: 'fidelity' },
    { type: 'accounts:login-auto', site: 'fidelity', on: false },
    { type: 'accounts:feedless', symbols: ['AAAA', 'BBB.B'] },
  ];
  // what postMessage carries is a structured clone of the object itself
  all.forEach((m) => expect(readViewerMessage(structuredClone(m))).toEqual(m));
});

test('a wrong viewer message is dropped', () => {
  [
    null, undefined, 'accounts:hello', [],
    { type: 'accounts:command' },
    { type: 'accounts:command', mode: 'trade' },
    { type: 'accounts:google', json: { token: 'x' } },
    { type: 'accounts:opened', site: 'bank' },
    { type: 'accounts:watch-set', on: 'yes' },
    { type: 'accounts:panel-set' },
    { type: 'accounts:lang' },
    { type: 'accounts:lang', lang: 'de' },
    { type: 'accounts:login-set', site: 'bank', user: 'u', pass: 'p' },
    { type: 'accounts:login-set', site: 'adp', user: 'u' },
    { type: 'accounts:login-forget' },
    { type: 'accounts:login-auto', site: 'adp' },
    { type: 'accounts:feedless' },
    { type: 'accounts:feedless', symbols: 'AAAA' },
    { type: 'accounts:feedless', symbols: ['AAAA', 1] },
    { type: 'accounts:feedless', symbols: ['<script>'] },
    { type: 'accounts:feedless', symbols: ['aaaa'] },
    { type: 'accounts:feedless', symbols: Array.from({ length: 201 }, (_, i) => `A${i}`) },
    { type: 'accounts:run', json: '{}' }, // a script message is not the viewer's
    { type: 'grid', json: '[]' },
  ].forEach((data) => expect(readViewerMessage(data)).toBeNull());
  // extra fields are not carried over
  expect(readViewerMessage({ type: 'accounts:hello', json: 'x' })).toEqual({ type: 'accounts:hello' });
  // the feedless list comes back sorted, an empty one is a list too
  expect(readViewerMessage({ type: 'accounts:feedless', symbols: ['CCCC', 'AAAA'] })).toEqual({ type: 'accounts:feedless', symbols: ['AAAA', 'CCCC'] });
  expect(readViewerMessage({ type: 'accounts:feedless', symbols: [] })).toEqual({ type: 'accounts:feedless', symbols: [] });
});
