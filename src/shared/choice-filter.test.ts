/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { ENUM_MAX, choicePart, choicesOf, clearChoices, enumChoices, enumColumns, filterParts, listButtons, pickAll, pickedChoices, toggleChoice } from './choice-filter';
import { filterRows } from './typed-columns';

const ROWS = ['Demo ···0043', 'Demo ROTH ···0730', 'Other ROTH ···5975', 'Stocks ···7325'].map((account) => ({ account }));
const COLS = [{ key: 'account', text: (r: { account: string }) => r.account }];
const shown = (filter: string) => filterRows(ROWS, COLS, { account: 'string' }, { account: filter }).map((r) => r.account);

test('a pick is an exact match the filter engine understands; several picks are OR', () => {
  expect(choicePart('Demo ···0043')).toBe('="Demo ···0043"');
  // exact: "Demo" alone would also show "Demo ROTH"
  expect(shown(toggleChoice('', 'Demo ···0043'))).toEqual(['Demo ···0043']);
  const two = toggleChoice(toggleChoice('', 'Demo ···0043'), 'Stocks ···7325');
  expect(two).toBe('="Demo ···0043", ="Stocks ···7325"');
  expect(shown(two)).toEqual(['Demo ···0043', 'Stocks ···7325']);
});

test('picking again takes the value out; what was typed by hand stays', () => {
  const all = ROWS.map((r) => r.account);
  let text = toggleChoice('roth', 'Stocks ···7325');
  expect(text).toBe('roth, ="Stocks ···7325"');
  expect(shown(text)).toEqual(['Demo ROTH ···0730', 'Other ROTH ···5975', 'Stocks ···7325']);
  expect(pickedChoices(text, all)).toEqual(['Stocks ···7325']);
  text = toggleChoice(text, 'Stocks ···7325');
  expect(text).toBe('roth');
  expect(pickedChoices(text, all)).toEqual([]);
  expect(clearChoices('roth, ="Stocks ···7325", ="Demo ···0043"', all)).toBe('roth');
  expect(clearChoices('="Stocks ···7325"', all)).toBe('');
});

test('a comma inside quotes does not cut a part; the offered values are the shown texts, once each', () => {
  expect(filterParts('="a, b", c ,, "d"')).toEqual(['="a, b"', 'c', '"d"']);
  expect(pickedChoices('="STOCKS ···7325"', ['Stocks ···7325'])).toEqual(['Stocks ···7325']); // any case
  expect(choicesOf([{ t: 'Dividend' }, { t: 'Interest' }, { t: 'Dividend' }, { t: '' }], (r) => r.t)).toEqual(['Dividend', 'Interest']);
});

test('enumChoices: repeated words, 2 to ENUM_MAX of them, sorted; unique names, one word or too many give none', () => {
  expect(enumChoices(['Monthly', 'Quarterly', 'Monthly', ' ', 'Annually', 'Quarterly'])).toEqual(['Annually', 'Monthly', 'Quarterly']);
  expect(enumChoices(['AAA DEMO', 'BBB DEMO', 'CCC DEMO'])).toEqual([]); // every value once: a name, not an enum
  expect(enumChoices(['Monthly', 'Monthly', ''])).toEqual([]); // one value: nothing to choose
  const many = Array.from({ length: ENUM_MAX + 1 }, (_, i) => `S${i}`);
  expect(enumChoices(many.concat(many))).toEqual([]);
  expect(enumChoices(many.slice(0, ENUM_MAX).concat('S0'))).toHaveLength(ENUM_MAX);
});

test('enumColumns: only the columns that read like an enum, by key', () => {
  const rows = [{ s: 'AAA', f: 'Monthly' }, { s: 'BBB', f: 'Quarterly' }, { s: 'CCC', f: 'Monthly' }];
  expect(enumColumns([{ key: 's', text: (r: typeof rows[number]) => r.s }, { key: 'f', text: (r: typeof rows[number]) => r.f }], rows)).toEqual({ f: ['Monthly', 'Quarterly'] });
});

test('All picks every value, None takes every pick out; typed parts stay; the buttons know when they do nothing', () => {
  const choices = ['Monthly', 'Quarterly', 'Annually'];
  expect(pickedChoices(pickAll('', choices), choices)).toEqual(choices);
  expect(pickAll('>=4, ="Monthly"', choices)).toBe('>=4, ="Monthly", ="Quarterly", ="Annually"');
  expect(clearChoices(pickAll('>=4', choices), choices)).toBe('>=4');
  expect(listButtons('', choices)).toEqual({ all: true, none: false }); // nothing picked: None does nothing
  expect(listButtons('="Monthly"', choices)).toEqual({ all: true, none: true });
  expect(listButtons(pickAll('', choices), choices)).toEqual({ all: false, none: true }); // all picked: All does nothing
});

test('contains: a pick is the bare value, a cell holding several values is found by any of them; comma = OR', () => {
  const rows = ['PWH PWL', 'PML', '', 'ATH PQH', 'PMH'].map((sweep) => ({ sweep }));
  const cols = [{ key: 'sweep', text: (r: { sweep: string }) => r.sweep }];
  const found = (filter: string) => filterRows(rows, cols, { sweep: 'string' }, { sweep: filter }).map((r) => r.sweep);
  const chips = ['PWL', 'PWH', 'PML', 'PMH', 'PQL', 'PQH', 'PYL', 'PYH', 'ATH'];
  expect(choicePart('PWL', 'contains')).toBe('PWL');
  // an exact pick would never find the cell with two chips
  expect(found(toggleChoice('', 'PWL'))).toEqual([]);
  expect(found(toggleChoice('', 'PWL', 'contains'))).toEqual(['PWH PWL']);
  const sells = toggleChoice(toggleChoice('', 'PMH', 'contains'), 'ATH', 'contains');
  expect(sells).toBe('PMH, ATH');
  expect(found(sells)).toEqual(['ATH PQH', 'PMH']);
  expect(pickedChoices(sells, chips, 'contains')).toEqual(['PMH', 'ATH']);
  expect(toggleChoice(sells, 'PMH', 'contains')).toBe('ATH');
  expect(listButtons(sells, chips, 'contains')).toEqual({ all: true, none: true });
  expect(pickAll('', chips, 'contains')).toBe(chips.join(', '));
  expect(clearChoices('>x, PMH, ATH', chips, 'contains')).toBe('>x');
  // an exact pick of the same word is not a contains pick
  expect(pickedChoices('="PMH"', chips, 'contains')).toEqual([]);
});
