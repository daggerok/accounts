/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { adpRows, adpShown, asAdpHidden, flipPart, onlySource, partOn, partOnly, pickPart, sourceChip, sourceTone, taxSlices, toggleSource } from './adp-sources';
import { LEAF_401K, buildTree, fidelityLeaf } from './scope-tree';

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

test('checkboxes toggle one chip, a click shows only it', () => {
  expect(toggleSource([], 'employer')).toEqual(['employer']);
  expect(toggleSource(['other', 'roth'], 'pretax')).toEqual(['roth', 'pretax', 'other']);
  expect(toggleSource(['roth', 'other'], 'roth')).toEqual(['other']);
  expect(onlySource('pretax')).toEqual(['roth', 'employer', 'other']);
});

test('only the rows of the shown chips stay; a stored list is cleaned', () => {
  expect(adpShown(ROWS, ['employer', 'other']).map((r) => r.net)).toEqual([1, 2]);
  expect(adpShown(ROWS, []).length).toBe(ROWS.length);
  expect(asAdpHidden(['other', 'nope', 3, 'roth'])).toEqual(['roth', 'other']);
  expect(asAdpHidden('roth')).toEqual([]);
});

test('the contributions by tax: Roth, pre-tax and the employer, the largest first, nothing for an empty one', () => {
  const notes = { free: 'Tax-free', deferred: 'Tax-deferred' };
  const s = taxSlices({ roth: 60, pretax: 0, employer: 40 }, { roth: 'Roth', pretax: 'Pre-tax', employer: 'Employer' }, notes);
  expect(s.map((x) => [x.name, x.note, x.noteTone, x.pct])).toEqual([['Roth', 'Tax-free', 'free', 60], ['Employer', 'Tax-deferred', 'ordinary', 40]]);
  expect(taxSlices({ roth: 0, pretax: 0, employer: 0 }, { roth: 'R', pretax: 'P', employer: 'E' }, notes)).toEqual([]);
});

test('the 401k history rows: the newest day first whatever the stored order, a day keeps its later read first', () => {
  const tx = (date: string, net: number) => ({ date, payDate: '', fund: 'F', type: 'x', kind: 'contribution' as const, source: 'roth' as const, quantity: 1, price: 1, net });
  expect(adpRows([tx('2026-01-15', 1), tx('2026-02-15', 2), tx('2025-12-15', 3), tx('2026-02-15', 4)]).map((r) => r.net)).toEqual([4, 2, 1, 3]);
});

test('the tax colour of a 401k source: Roth tax-free, pre-tax and the employer ordinary income when taken out, none qualified', () => {
  expect((['roth', 'pretax', 'employer'] as const).map(sourceTone)).toEqual(['free', 'ordinary', 'ordinary']);
});

// the money sources as part chips under the 401k chip of the strip (moved here with the strip of the ADP pages)
const tree = buildTree({ fidelity: [{ number: 'A1', name: 'Joint', group: 'Investment' }], k401: true });
const K = LEAF_401K;
const A1 = fidelityLeaf('A1');
const arr = (s: ReadonlySet<string>) => Array.from(s);

test('a part is on while the 401k is ticked and the part shown; framed when it alone is on', () => {
  expect(partOn(new Set([K]), [], 'roth')).toBe(true);
  expect(partOn(new Set([K]), ['roth'], 'roth')).toBe(false);
  // nothing ticked shows everything, yet the boxes stay clear like every other box of the strip
  expect(partOn(new Set(), [], 'roth')).toBe(false);
  expect(partOnly(new Set([K]), ['pretax', 'employer', 'other'], 'roth')).toBe(true);
  expect(partOnly(new Set([K]), ['pretax'], 'roth')).toBe(false);
});

test('the box of a part: ticks the 401k with only it, flips it, the last one off takes the 401k away', () => {
  // the 401k not ticked: it is ticked with only this part, the ticked accounts stay
  const a = flipPart(tree, new Set([A1]), [], 'roth');
  expect([arr(a.ticked), a.hidden]).toEqual([[A1, K], ['pretax', 'employer', 'other']]);
  // ticked: the part flips
  const b = flipPart(tree, new Set([K]), ['other'], 'roth');
  expect([arr(b.ticked), b.hidden]).toEqual([[K], ['roth', 'other']]);
  // the last part switched off: the 401k goes, every part shown for the next time
  const c = flipPart(tree, new Set([A1, K]), ['pretax', 'employer', 'other'], 'roth');
  expect([arr(c.ticked), c.hidden]).toEqual([[A1], []]);
});

test('a click on a part: the 401k ticked with only that part, the rest of the scope stays', () => {
  const a = pickPart(tree, new Set(), 'employer');
  expect([arr(a.ticked), a.hidden]).toEqual([[K], ['roth', 'pretax', 'other']]);
  expect(arr(pickPart(tree, new Set([A1, K]), 'other').ticked)).toEqual([A1, K]);
});
