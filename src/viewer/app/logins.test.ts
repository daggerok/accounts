/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { SAVE_ANSWER_MS, confirmedSaves } from './logins';

test('a Save counts as confirmed when the answer shows the site saved within 10 s, a second Save of the same too', () => {
  const state = { fidelity: { saved: true, user: 'a***', auto: true, refused: false }, adp: { saved: true, user: 'b***', auto: true, refused: false } };
  const now = 1_000_000;
  expect(confirmedSaves({ adp: now - 2_000 }, state, now)).toEqual(['adp']);
  // nothing saved from here: an answer is no confirmation (the sections stay as the owner left them)
  expect(confirmedSaves({}, state, now)).toEqual([]);
  // the script did not take it
  expect(confirmedSaves({ fidelity: now - 1_000 }, { fidelity: { ...state.fidelity, saved: false } }, now)).toEqual([]);
  // too late: an answer of something else
  expect(confirmedSaves({ adp: now - SAVE_ANSWER_MS }, state, now)).toEqual([]);
});
