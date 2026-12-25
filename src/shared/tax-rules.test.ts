/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { RULES, rulesFor } from './tax-rules';
import { RULES_2026 } from './tax-rules-2026';

test('2026 federal MFJ: standard deduction, the seven brackets, 0/15/20 on top, the limits', () => {
  const f = RULES_2026.federal;
  expect(f.standardDeduction).toBe(32_200);
  expect(f.ordinary.map((b) => [b.upTo, b.rate])).toEqual([[24_800, 0.10], [100_800, 0.12], [211_400, 0.22], [403_550, 0.24], [512_450, 0.32], [768_700, 0.35], [Infinity, 0.37]]);
  expect(f.preferential.map((b) => [b.upTo, b.rate])).toEqual([[98_900, 0], [613_700, 0.15], [Infinity, 0.20]]);
  expect([f.foreignCreditWithout1116, f.capitalLossLimit, f.niitRate, f.niitThreshold]).toEqual([600, 3_000, 0.038, 250_000]);
});

// the numbers typed again from the official pages named in each file
test.each([
  ['2023', 27_700, [22_000, 89_450, 190_750, 364_200, 462_500, 693_750, Infinity], [89_250, 553_850, Infinity], [2_000, 1_600], [22_500, 7_500]],
  ['2024', 29_200, [23_200, 94_300, 201_050, 383_900, 487_450, 731_200, Infinity], [94_050, 583_750, Infinity], [2_000, 1_700], [23_000, 7_500]],
  // the standard deduction and the child credit as Public Law 119-21 changed them for 2025
  ['2025', 31_500, [23_850, 96_950, 206_700, 394_600, 501_050, 751_600, Infinity], [96_700, 600_050, Infinity], [2_200, 1_700], [23_500, 7_500]],
] as const)('%s federal MFJ', (year, deduction, ordinary, preferential, child, deferral) => {
  const f = RULES[year]!.federal;
  expect(RULES[year]!.year).toBe(year);
  expect(f.standardDeduction).toBe(deduction);
  expect(f.ordinary.map((b) => b.upTo)).toEqual([...ordinary]);
  expect(f.ordinary.map((b) => b.rate)).toEqual([0.10, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37]);
  expect(f.preferential.map((b) => b.upTo)).toEqual([...preferential]);
  expect(f.preferential.map((b) => b.rate)).toEqual([0, 0.15, 0.20]);
  expect([f.childCredit.perChild, f.childCredit.refundablePerChild]).toEqual([...child]);
  expect([f.electiveDeferralLimit, f.catchUp50]).toEqual([...deferral]);
  expect([f.foreignCreditWithout1116, f.capitalLossLimit, f.niitRate, f.niitThreshold]).toEqual([600, 3_000, 0.038, 250_000]);
  expect([f.childCredit.phaseOutFrom, f.childCredit.phaseOutStep, f.childCredit.phaseOutPerStep, f.childCredit.earnedFloor, f.childCredit.earnedRate]).toEqual([400_000, 1_000, 50, 2_500, 0.15]);
});

// the "$x plus r% of the excess" of the Rev. Procs., typed from the tables
test.each([
  ['2023', [2_200, 10_294, 32_580, 74_208, 105_664, 186_601.5]],
  ['2024', [2_320, 10_852, 34_337, 78_221, 111_357, 196_669.5]],
  ['2025', [2_385, 11_157, 35_302, 80_398, 114_462, 202_154.5]],
] as const)('%s: the tax at the top of each bracket is the one the IRS table prints', (year, printed) => {
  let sum = 0;
  let from = 0;
  RULES[year]!.federal.ordinary.slice(0, -1).forEach((b, i) => {
    sum += (b.upTo - from) * b.rate;
    from = b.upTo;
    expect(sum).toBeCloseTo(printed[i]!, 6);
  });
});

test.each(['2023', '2024', '2025', '2026'])('%s NJ Table B joint: eight rows, the exemptions', (year) => {
  const nj = RULES[year]!.nj;
  expect(nj.brackets.map((b) => b.subtract)).toEqual([0, 70, 420, 1_154.5, 2_775, 4_042.5, 17_042.5, 34_842.5]);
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
  ['2023', '2024', '2025'].forEach((y) => expect(rulesFor(y)).toEqual({ rules: RULES[y]!, fallback: false }));
  const later = rulesFor('2031');
  expect(later.fallback).toBe(true);
  expect(later.rules.year).toBe('2026');
  expect(rulesFor('2019').fallback).toBe(true);
});
