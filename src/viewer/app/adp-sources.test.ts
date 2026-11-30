/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { adpShown, allSources, asAdpHidden, onlySource, sourceChip, sourcesIn, toggleSource } from './adp-sources';

// made-up rows, no real amounts
const ROWS = [
  { kind: 'contribution', source: 'roth', net: 1 },
  { kind: 'contribution', source: 'pretax', net: 2 },
  { kind: 'contribution', source: 'match', net: 3 },
  { kind: 'contribution', source: 'nec', net: 4 },
  { kind: 'dividend', source: '', net: 5 },
  { kind: 'fee', source: '', net: -6 },
] as const;

test('each row has one chip: Roth, Pre-tax, the employer (match or non-elective), or the rest', () => {
  expect(ROWS.map(sourceChip)).toEqual(['roth', 'pretax', 'employer', 'employer', 'other', 'other']);
  // a contribution the site named with no known source is not lost: it goes with the rest
  expect(sourceChip({ kind: 'contribution', source: '' })).toBe('other');
});

test('the strip shows the chips the rows have, in a fixed order; every chip when there are no rows', () => {
  expect(sourcesIn([ROWS[4], ROWS[0]])).toEqual(['roth', 'other']);
  expect(sourcesIn([])).toEqual(['roth', 'pretax', 'employer', 'other']);
});

test('checkboxes toggle one chip, a click shows only it, All sources shows all or none', () => {
  expect(toggleSource([], 'employer')).toEqual(['employer']);
  expect(toggleSource(['other', 'roth'], 'pretax')).toEqual(['roth', 'pretax', 'other']);
  expect(toggleSource(['roth', 'other'], 'roth')).toEqual(['other']);
  expect(onlySource('pretax')).toEqual(['roth', 'employer', 'other']);
  const present = sourcesIn(ROWS);
  expect(allSources([], present)).toEqual(['roth', 'pretax', 'employer', 'other']);
  expect(allSources(['roth'], present)).toEqual([]);
  // a chip hidden while its rows are gone does not count against All sources
  expect(allSources(['employer'], ['roth', 'other'])).toEqual(['roth', 'pretax', 'employer', 'other']);
});

test('only the rows of the shown chips stay; a stored list is cleaned', () => {
  expect(adpShown(ROWS, ['employer', 'other']).map((r) => r.net)).toEqual([1, 2]);
  expect(adpShown(ROWS, []).length).toBe(ROWS.length);
  expect(asAdpHidden(['other', 'nope', 3, 'roth'])).toEqual(['roth', 'other']);
  expect(asAdpHidden('roth')).toEqual([]);
});
