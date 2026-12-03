/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { RULES, RULES_2026, rulesFor } from './tax-rules-2026';

test('2026 federal MFJ: standard deduction, the seven brackets, 0/15/20 on top, the limits', () => {
  const f = RULES_2026.federal;
  expect(f.standardDeduction).toBe(32_200);
  expect(f.ordinary.map((b) => [b.upTo, b.rate])).toEqual([[24_800, 0.10], [100_800, 0.12], [211_400, 0.22], [403_550, 0.24], [512_450, 0.32], [768_700, 0.35], [Infinity, 0.37]]);
  expect(f.preferential.map((b) => [b.upTo, b.rate])).toEqual([[98_900, 0], [613_700, 0.15], [Infinity, 0.20]]);
  expect([f.foreignCreditWithout1116, f.capitalLossLimit, f.niitRate, f.niitThreshold]).toEqual([600, 3_000, 0.038, 250_000]);
});

test('2026 NJ Table B joint: eight rows, the exemptions', () => {
  const nj = RULES_2026.nj;
  expect(nj.brackets.map((b) => [b.upTo, b.rate])).toEqual([[20_000, 0.014], [50_000, 0.0175], [70_000, 0.0245], [80_000, 0.035], [150_000, 0.05525], [500_000, 0.0637], [1_000_000, 0.0897], [Infinity, 0.1075]]);
  expect([nj.exemptionPerSpouse, nj.exemptionPerDependent]).toEqual([1_000, 1_500]);
});

test('NJ subtractions agree with the bracket sum at the top of each row, except the 3.5% row the table puts 0.50 higher', () => {
  // the bracket sum at a row's top: income x rate - subtract of that row must equal the sum of every row up to there.
  // 20k: 280 = 20,000 x 1.4%; 50k: 280 + 30,000 x 1.75% = 805 = 50,000 x 1.75% - 70; 70k: 805 + 20,000 x 2.45% = 1,295 =
  // 70,000 x 2.45% - 420; 80k: 1,295 + 10,000 x 3.5% = 1,645, but 80,000 x 3.5% - 1,154.50 = 1,645.50 (NJ's own table,
  // kept as published); 150k: 1,645 + 70,000 x 5.525% = 5,512.50 = 150,000 x 5.525% - 2,775; and so on
  const rows = RULES_2026.nj.brackets;
  let sum = 0;
  let from = 0;
  rows.slice(0, -1).forEach((b) => {
    sum += (b.upTo - from) * b.rate;
    from = b.upTo;
    const formula = b.upTo * b.rate - b.subtract;
    expect(formula - sum).toBeCloseTo(b.rate === 0.035 ? 0.5 : 0, 6);
  });
});

test('a year with its rules uses them; a year without uses the latest and says so', () => {
  expect(rulesFor('2026')).toEqual({ rules: RULES['2026']!, fallback: false });
  const later = rulesFor('2031');
  expect(later.fallback).toBe(true);
  expect(later.rules.year).toBe('2026');
  expect(rulesFor('2019').fallback).toBe(true);
});
