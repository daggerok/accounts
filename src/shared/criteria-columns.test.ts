/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { parseCriteria } from './criteria';
import { buyColumns, buyKey, hasKeepNa, hideNewKeys, isBuyKey, levelFilter, levelOf, toggleKeepNa, withoutKeepNa } from './criteria-columns';
import { compile } from './typed-columns';
import { FILE } from './fixtures/criteria';

test('the columns follow the defs of the file: no id is written in the code, a renamed id is a new column', () => {
  const defs = parseCriteria(FILE)!.defs;
  const keys = buyColumns(defs).map((c) => c.key);
  expect(keys).toEqual(['buy:cPe', 'buy:cDivCover', 'buy:valuationSum', 'buy:dividendsSum', 'buy:rank', 'buy:redFlagCount', 'buy:redFlags', 'buy:stops', 'buy:tags']);
  const renamed = defs.map((d) => (d.id === 'cPe' ? { ...d, id: 'cPe5Y' } : d));
  expect(buyColumns(renamed).map((c) => c.key)).toContain('buy:cPe5Y');
  expect(buyColumns(renamed).map((c) => c.key)).not.toContain('buy:cPe');
  expect(isBuyKey(buyKey('x'))).toBe(true);
  expect(isBuyKey('marketCap')).toBe(false);
});

test('a column seen for the first time starts hidden, once; a later choice of the owner is kept', () => {
  const first = hideNewKeys(['a'], [], ['buy:x', 'buy:y']);
  expect(first).toEqual({ hidden: ['a', 'buy:x', 'buy:y'], seen: ['buy:x', 'buy:y'] });
  // the owner turns x on: it is in seen, so it stays on
  const again = hideNewKeys(['a', 'buy:y'], first.seen, ['buy:x', 'buy:y']);
  expect(again.hidden).toEqual(['a', 'buy:y']);
  expect(again.seen).toBe(first.seen);
  // a new column of a later file joins hidden
  expect(hideNewKeys(['buy:y'], first.seen, ['buy:x', 'buy:z']).hidden).toEqual(['buy:y', 'buy:z']);
});

test('level buttons: Good sets >0, with keep N/A >0,? (no space), Any clears; a typed filter stays as typed', () => {
  expect(levelFilter('good', false)).toBe('>0');
  expect(levelFilter('good', true)).toBe('>0,?');
  expect(levelFilter('ok', false)).toBe('>-1');
  expect(levelFilter('great', true)).toBe('>1,?');
  expect(levelFilter(null, true)).toBe('');
  expect(levelOf('>0')).toBe('good');
  expect(levelOf('>0,?')).toBe('good');
  expect(levelOf('>0, ?')).toBe('good');
  expect(levelOf('>=3')).toBeNull();
  expect(hasKeepNa('>0,?')).toBe(true);
  expect(hasKeepNa('>0')).toBe(false);
  expect(withoutKeepNa('>0,?')).toBe('>0');
  expect(toggleKeepNa('>0', true)).toBe('>0,?');
  expect(toggleKeepNa('>0,?', false)).toBe('>0');
  expect(toggleKeepNa('>=3 <8', true)).toBe('>=3 <8,?');
  expect(toggleKeepNa('', true)).toBe('');
});

test('every filter text of the buttons is a filter the engine reads', () => {
  ['>-1', '>0', '>1', '>-1,?', '>0,?', '>1,?'].forEach((f) => expect(compile(f, 'number')!.ok).toBe(true));
  // the number cell of an integer, -1 and 0 around the >-1 edge
  const t = compile('>-1', 'number')!;
  expect([-2, -1, 0, 1].map((n) => t.ok && t.test(n, ''))).toEqual([false, false, true, true]);
});
