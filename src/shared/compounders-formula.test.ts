/// <reference types="bun" />
/// <reference lib="esnext" />
// The formulas of the compounder measures in both formats of the dataset: a plain string (data published before the i18n of
// compounders-scores) and { en, ru } (after it); a missing language falls back to English. Made-up ids and texts only
import { expect, test } from 'bun:test';
import { formulaOf, measuresOf, sourceFromJson } from './compounders';
import { breakdownOf } from './compounder-score';
import { compounderCols } from '../viewer/ui/compounder-cols';
import type { CompoundersState } from '../viewer/app/compounders-feed';

const fields = [
  { id: 'mOld', in: 'values', name: { en: 'Old', ru: 'Старый' }, formula: 'made-up ratio' },
  { id: 'mNew', in: 'values', name: { en: 'New', ru: 'Новый' }, formula: { en: 'made-up share', ru: 'выдуманная доля' } },
  { id: 'mEn', in: 'values', name: { en: 'En only', ru: 'Только англ.' }, formula: { en: 'made-up count' } },
];

test('formulaOf reads a string, { en, ru }, an object without ru, and nothing', () => {
  expect(formulaOf('abc')).toEqual({ en: 'abc', ru: 'abc' });
  expect(formulaOf({ en: 'abc', ru: 'абв' })).toEqual({ en: 'abc', ru: 'абв' });
  expect(formulaOf({ en: 'abc' })).toEqual({ en: 'abc', ru: 'abc' });
  expect(formulaOf({ en: 'abc', ru: '' })).toEqual({ en: 'abc', ru: 'abc' });
  expect(formulaOf(undefined)).toEqual({ en: '', ru: '' });
  expect(formulaOf(5)).toEqual({ en: '', ru: '' });
});

test('measuresOf carries both formats as { en, ru }', () => {
  expect(measuresOf(['mOld', 'mNew', 'mEn', 'mNone'], fields).map((m) => [m.id, m.formula])).toEqual([
    ['mOld', { en: 'made-up ratio', ru: 'made-up ratio' }],
    ['mNew', { en: 'made-up share', ru: 'выдуманная доля' }],
    ['mEn', { en: 'made-up count', ru: 'made-up count' }],
    ['mNone', { en: '', ru: '' }],
  ]);
});

test('a cached source with the old string formula or the new object is read back', () => {
  const base = { generatedAt: 'g', asOf: 'a', defs: [], entries: {} };
  const old = sourceFromJson({ ...base, measures: [{ id: 'mOld', name: { en: 'Old', ru: 'Старый' }, formula: 'made-up ratio' }] });
  expect(old!.measures[0]!.formula).toEqual({ en: 'made-up ratio', ru: 'made-up ratio' });
  const next = sourceFromJson({ ...base, measures: [{ id: 'mNew', name: { en: 'New', ru: 'Новый' }, formula: { en: 'made-up share', ru: 'выдуманная доля' } }] });
  expect(next!.measures[0]!.formula).toEqual({ en: 'made-up share', ru: 'выдуманная доля' });
});

test('the breakdown carries the formula of both languages; the column hint follows the language', () => {
  const measures = measuresOf(['mOld', 'mNew'], fields);
  const defs = [{ id: 'cA', icon: '🅰', group: 'g', reads: ['mOld', 'mNew'], range: [-3, 2] as [number, number], name: { en: 'A', ru: 'А' }, tip: { en: 'a', ru: 'а' }, levels: '', substitute: false }];
  const b = breakdownOf({ ticker: 'DEMO', cA: 1, mOld: 1, mNew: 2 }, defs, measures, true);
  expect(b.rows[0]!.values.map((v) => v.formula)).toEqual([{ en: 'made-up ratio', ru: 'made-up ratio' }, { en: 'made-up share', ru: 'выдуманная доля' }]);
  const state = { loadedAt: 1, asked: ['DEMO'], version: null, source: { generatedAt: 'g', asOf: '2026-01-01', defs, measures, entries: {} } } as unknown as CompoundersState;
  const hint = (locale: 'en' | 'ru', key: string): string => compounderCols(state, locale).find((c) => c.key === key)!.hint!.split('\n')[0]!;
  expect(hint('en', 'cs:mNew')).toBe('made-up share');
  expect(hint('ru', 'cs:mNew')).toBe('выдуманная доля');
  expect(hint('ru', 'cs:mOld')).toBe('made-up ratio');
});

test('levelsText translates the words of a level text in Russian and leaves the numbers and other shapes', async () => {
  const { levelsText } = await import('./criteria');
  expect(levelsText('high: 25, 18, 0 (+3..-2), else -3', 'en')).toBe('high: 25, 18, 0 (+3..-2), else -3');
  expect(levelsText('high: 25, 18, 0 (+3..-2), else -3', 'ru')).toBe('выше - лучше: 25, 18, 0 (+3..-2), иначе -3');
  expect(levelsText('low: 10, 20 (+2..-1), else -2', 'ru')).toBe('ниже - лучше: 10, 20 (+2..-1), иначе -2');
  expect(levelsText('some other text', 'ru')).toBe('some other text');
  expect(levelsText('', 'ru')).toBe('');
});
