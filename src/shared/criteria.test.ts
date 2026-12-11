/// <reference types="bun" />
/// <reference lib="esnext" />
// The buy criteria file as accounts reads it: inline files with made-up tickers (Demo, 1111), never real holdings
import { expect, test } from 'bun:test';
import { FILE } from './fixtures/criteria';
import { entryOf, flagsText, naReason, parseCriteria, parseLevels, scoreClass, scoreWord, stopsText, whyLine, type CriteriaFile } from './criteria';

const file = (): CriteriaFile => parseCriteria(FILE)!;

test('parseCriteria reads an inline file of two rows and refuses a foreign one', () => {
  const f = file();
  expect(f.rows.length).toBe(2);
  expect(f.defs.map((d) => d.id)).toEqual(['cPe', 'cDivCover']);
  expect(f.stops[0]!.title.ru).toBe('Демо-стоп');
  expect(parseCriteria(null)).toBeNull();
  expect(parseCriteria({ ...FILE, schemaVersion: 2 })).toBeNull();
  expect(parseCriteria({ ...FILE, rows: [['Demo']] })).toBeNull(); // a row of another width
  expect(parseCriteria({ ...FILE, fields: ['pe'] , rows: []})).toBeNull(); // no symbol field
  // a def without an id is dropped, the rest is read
  expect(parseCriteria({ ...FILE, defs: [{ group: 'x' }, ...FILE.defs] })!.defs.length).toBe(2);
});

test('entryOf gives the values of a symbol by field name, null for an unknown one', () => {
  const f = file();
  expect(entryOf(f, 'Demo')!.cPe).toBe(-2);
  expect(entryOf(f, '1111')!.businessType).toBe('bank');
  expect(entryOf(f, 'NOPE')).toBeNull();
});

test('scoreWord: 2 great, 1 good, 0 so-so, -1 weak, -3 bad, null null', () => {
  expect(scoreWord(2)).toBe('great');
  expect(scoreWord(3)).toBe('great');
  expect(scoreWord(1)).toBe('good');
  expect(scoreWord(0)).toBe('so-so');
  expect(scoreWord(-1)).toBe('weak');
  expect(scoreWord(-2)).toBe('bad');
  expect(scoreWord(-3)).toBe('bad');
  expect(scoreWord(null)).toBeNull();
  expect(scoreClass(2)).toContain('gain');
  expect(scoreClass(1)).toBe('gain');
  expect(scoreClass(0)).toBe('');
  expect(scoreClass(-1)).toBe('loss');
  expect(scoreClass(-3)).toContain('loss');
  expect(scoreClass(null)).toBe('text-muted');
});

test('whyLine builds the text from the definition, the raw value and the integer, in both languages', () => {
  const f = file();
  const [pe, cover] = f.defs as [typeof f.defs[number], typeof f.defs[number]];
  expect(parseLevels(pe.levels)).toEqual({ dir: 'low', bounds: [10, 15, 20, 25, 35, 50], first: 3, rest: -3 });
  expect(whyLine(pe, entryOf(f, 'Demo')!, 'en')).toBe('P/E 39.2: up to 50, bad (-2)');
  expect(whyLine(pe, entryOf(f, 'Demo')!, 'ru')).toBe('P/E 39.2: до 50, плохо (-2)');
  // no level table: the name, the value, the word
  expect(whyLine(cover, entryOf(f, 'Demo')!, 'en')).toBe('Dividend cover 40: good (+1)');
  expect(parseLevels('')).toBeNull();
});

test('an N/A cell names its reason: the business type, no dividend, or no data', () => {
  const f = file();
  const [pe, cover] = f.defs as [typeof f.defs[number], typeof f.defs[number]];
  expect(naReason(pe, entryOf(f, '1111')!, 'en')).toBe('not applicable: bank');
  expect(naReason(pe, entryOf(f, '1111')!, 'ru')).toBe('неприменимо: банк');
  expect(naReason(cover, { ...entryOf(f, 'Demo')!, cDivCover: null, dividendYield: 0 }, 'en')).toBe('not applicable: no dividend');
  expect(naReason(pe, { ...entryOf(f, 'Demo')!, cPe: null }, 'en')).toBe('no data');
  expect(naReason(pe, entryOf(f, 'Demo')!, 'en')).toBe('');
  expect(whyLine(pe, entryOf(f, '1111')!, 'en')).toBe('not applicable: bank');
});

test('the red flags and stops texts follow the file, worst first', () => {
  const f = file();
  expect(flagsText(entryOf(f, 'Demo')!, f.defs, 'en')).toBe('💰 P/E -2');
  expect(stopsText(entryOf(f, 'Demo')!, f.stops, 'ru')).toBe('🪤 Демо-стоп');
  expect(flagsText(entryOf(f, '1111')!, f.defs, 'en')).toBe('');
});
