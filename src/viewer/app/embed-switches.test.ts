/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { readEmbedScroll } from './embed-scroll';
import { readEmbedState, readEmbedGo } from './frame-loading';
import { readEmbedTabs } from './embed-tabs';
import { headSwitches, hostSet, readEmbedSwitches } from './embed-switches';

const OK = 'https://daggerok.github.io';
const state = {
  period: 'Y', view: 'C',
  periods: [
    { id: 'Y', label: 'Annual', short: 'Y', name: 'Annual: each fiscal year (10-K)', off: null },
    { id: 'Q', label: 'Quarters', short: 'Q', name: 'Quarters', off: null },
    { id: 'TTM', label: 'TTM', short: 'TTM', name: 'TTM', off: null },
  ],
  views: [{ id: 'C', label: 'Charts', name: 'Show charts' }, { id: 'T', label: 'Table', name: 'Show the table' }],
  labels: { period: 'Period', view: 'Charts / table' }, hosted: true, busy: false,
};
const M = { source: 'stocks-embed', ticker: 'AMGN', switches: state };

test('the switches of a Stocks message', () => {
  const r = readEmbedSwitches(M, OK, 'AMGN', OK);
  expect(r).toMatchObject({ period: 'Y', view: 'C', hosted: true, busy: false });
  if (!r || typeof r === 'string') throw new Error('no switches');
  expect(r.periods.map((p) => p.short)).toEqual(['Y', 'Q', 'TTM']);
  expect(r.views.map((v) => v.label)).toEqual(['Charts', 'Table']);
  expect(readEmbedSwitches(M, 'https://evil.example', 'AMGN', OK)).toBeNull();
  expect(readEmbedSwitches({ ...M, ticker: 'MSFT' }, OK, 'AMGN', OK)).toBe('away');
  expect(readEmbedSwitches({ ...M, switches: null }, OK, 'AMGN', OK)).toBe('none');
  expect(readEmbedSwitches({ source: 'stocks-embed', ticker: 'AMGN', tabs: [] }, OK, 'AMGN', OK)).toBeNull();
  expect(readEmbedSwitches({ ...M, switches: { ...state, periods: state.periods.slice(1) } }, OK, 'AMGN', OK)).toBeNull();
  expect(readEmbedSwitches({ ...M, switches: { ...state, period: 'W' } }, OK, 'AMGN', OK)).toBeNull();
});

test('it disturbs no other reader of the embed messages', () => {
  expect(readEmbedTabs(M, OK, 'AMGN', OK)).toBeNull();
  expect(readEmbedScroll(M, OK, 'AMGN', OK)).toBeNull();
  expect(readEmbedState(M, OK, 'AMGN', OK)).toBeNull();
  expect(readEmbedGo(M, OK, 'AMGN', OK)).toBeNull();
});

test('a click and the head', () => {
  expect(hostSet('amgn', { view: 'T' })).toEqual({ source: 'stocks-host', ticker: 'AMGN', set: { view: 'T' } });
  const r = readEmbedSwitches({ ...M, switches: { ...state, hosted: false } }, OK, 'AMGN', OK);
  expect(headSwitches(typeof r === 'string' ? null : r)).toBeNull();
});
