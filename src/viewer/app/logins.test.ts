/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { parseLogins } from './logins';

test('the state of the logins as the script posts it', () => {
  expect(parseLogins(JSON.stringify({ fidelity: { saved: true, user: 'som****', auto: false, refused: false }, adp: { saved: false, user: null, auto: true, refused: true } }))).toEqual({
    fidelity: { saved: true, user: 'som****', auto: false, refused: false },
    adp: { saved: false, user: null, auto: true, refused: true },
  });
  expect(parseLogins('{"other":1}')).toEqual({});
  expect(parseLogins('nope')).toBeNull();
});
