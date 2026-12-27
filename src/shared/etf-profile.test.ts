/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { badgeName, badgeText, badgeTip, choicesOf, etfBadgesOf, etfField, etfSymbols, isEtfKey, parseEtfProfile } from './etf-profile';
import { PROFILE_FILE as F } from './fixtures/etf-profile.test.fixture';
import { filterRows, type TypedColumn } from './typed-columns';

test('the file is read by field name; a broken one is no file', () => {
  const file = parseEtfProfile(F)!;
  expect(etfSymbols(file)).toEqual(['DEMO', '1111']);
  expect(parseEtfProfile({ ...F, schemaVersion: 2 })).toBeNull();
  expect(parseEtfProfile({ ...F, rows: [['DEMO']] })).toBeNull();
  expect(parseEtfProfile(null)).toBeNull();
  // the order of the fields is the file's own
  const turned = parseEtfProfile({ ...F, fields: [...F.fields].reverse(), rows: F.rows.map((r) => [...r].reverse()) })!;
  expect(etfBadgesOf(turned, 'DEMO')).toEqual(etfBadgesOf(file, 'DEMO'));
});

test('the badges of a symbol, their filter words, names and lists', () => {
  const file = parseEtfProfile(F)!;
  const demo = etfBadgesOf(file, 'DEMO')!;
  expect(demo).toEqual({
    strategy: [{ id: 'LOW_VOLATILITY', verified: true }, { id: 'CURRENCY_HEDGED', verified: true }],
    benchmark: [], weighting: [{ id: 'EQUAL_WEIGHTED', verified: false }], tax: [{ id: 'NO_K1_VERIFIED', verified: true }], role: [],
  });
  expect(etfBadgesOf(file, 'NOPE')).toBeNull();
  expect([demo.strategy, demo.weighting, demo.benchmark].map(badgeText)).toEqual(['LOW_VOLATILITY CURRENCY_HEDGED', 'EQUAL_WEIGHTED?', '']);
  expect(badgeName(file.enums, 'weighting', 'EQUAL_WEIGHTED', 'ru')).toBe('Равные веса');
  expect(badgeName(file.enums, 'role', 'X', 'en')).toBe('X');
  expect(badgeTip(file.enums, 'tax', 'NO_K1_VERIFIED', 'en')).toBe('Checked');
  expect(badgeTip(file.enums, 'strategy', 'LOW_VOLATILITY', 'en')).toBe('');
  expect(choicesOf(file.enums, 'strategy')).toEqual(['LOW_VOLATILITY', 'CURRENCY_HEDGED']);
  expect([isEtfKey('etf:tax'), isEtfKey('buy:eTax'), etfField('etf:role'), etfField('etf:nope')]).toEqual([true, false, 'role', null]);
});

test('a filter of an id finds the unchecked label too; a comma is OR', () => {
  const col: TypedColumn<string> = { key: 'w', text: (s) => s, type: 'string' };
  const rows = ['EQUAL_WEIGHTED?', 'EQUAL_WEIGHTED', 'MARKET_CAP_WEIGHTED'];
  const found = (filter: string) => filterRows(rows, [col], { w: 'string' }, { w: filter });
  expect(found('EQUAL_WEIGHTED')).toEqual(rows.slice(0, 2));
  expect(found('EQUAL_WEIGHTED, MARKET_CAP_WEIGHTED')).toEqual(rows);
});
