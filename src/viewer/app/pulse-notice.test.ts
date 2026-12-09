/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { lines } from '../../shared/notice-words';
import { MAX_CARDS, updateWords } from './pulse-notice';

const said = (names: string[], site?: 'fidelity' | 'adp') => lines(updateWords(names, site));

test('a heading, then one line a card (owner 2026-12-09: "where is our list items?")', () => {
  expect(said(['Movers', 'Income'], 'fidelity')).toEqual(['Updated on this page:', 'Movers', 'Income']);
  const six = ['Accounts', 'Sector allocation', 'Security type allocation', 'Your top and bottom movers', 'Near a 52-week high or low', 'Income'];
  expect(said(['Fidelity', ...six], 'fidelity')).toHaveLength(1 + 6);
});

test('the site name is not a card, unless it is all that glowed; ADP names its own', () => {
  expect(said(['Fidelity', 'Movers'], 'fidelity')).toEqual(['Updated on this page:', 'Movers']);
  expect(said(['fidelity'], 'fidelity')).toEqual(['Updated on this page:', 'fidelity']);
  expect(said(['ADP 401k', 'Contributions'], 'adp')).toEqual(['Updated on this page:', 'Contributions']);
  expect(said(['Fidelity', 'Movers'], 'adp')).toEqual(['Updated on this page:', 'Fidelity', 'Movers']);
});

test('past MAX_CARDS the rest is one "and N more" line', () => {
  const names = Array.from({ length: MAX_CARDS + 3 }, (_, i) => `c${i}`);
  const out = said(names, 'fidelity');
  expect(out).toHaveLength(1 + MAX_CARDS + 1);
  expect(out[out.length - 1]).toBe('and 3 more');
  expect(said(names.slice(0, MAX_CARDS), 'fidelity')).toHaveLength(1 + MAX_CARDS);
});
