/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { RULES_2026 } from '../../shared/tax-rules-2026';
import type { TaxYtd } from '../../shared/tax-summary';
import { DEFAULT_HOUSEHOLD, bracketTax, federalTax, investmentIncome, investmentTax, netCapital, nextBracket, njTax, type Household, type InvestmentTax } from './taxes';

// made-up households and incomes only; every expected number is worked out by hand in the comment next to it
const R = RULES_2026;
const ytd = (boxes: Record<string, number>, o: Partial<TaxYtd> = {}): TaxYtd => ({ asOf: '2026-11-30', boxes, shortTerm: null, longTerm: null, ...o });
const tax = (h: Household, ...ytds: TaxYtd[]): InvestmentTax => investmentTax(R, h, investmentIncome(ytds));
// H1: 110,000 wages, one NJ dependent, standard: federal taxable 77,800 (12%), NJ taxable 110,000 - 2,000 - 1,500 = 106,500 (5.525%)
const H1: Household = { ...DEFAULT_HOUSEHOLD, grossWages: 110_000, njDependents: 1 };
const close = (actual: number | null, expected: number) => expect(actual!).toBeCloseTo(expected, 6);

test('the default household of Settings -> Taxes', () => {
  expect(DEFAULT_HOUSEHOLD).toEqual({ filing: 'mfj', state: 'NJ', grossWages: 125_000, pretax401k: 0, otherPretax: 0, njDependents: 2, deduction: { kind: 'standard' } });
});

test('investment income: the boxes of every shown account summed, nulls as 0, the oldest day', () => {
  const a = ytd({
    '1099-DIV 1A': 300, '1099-DIV 1B': 200, '1099-DIV 1C': 100, '1099-DIV 2': 50, '1099-INT 1': 10.1, '1099-INT 3': 20.2,
    '1099-MISC 2': 1, '1099-MISC 3': 2, '1099-MISC 8': 3, '1099-OID 1': 4, '1099-OID 8': 5,
    '1099-DIV 7': 6, '1099-INT 6': 0.5, '1099-DIV 4': 7, '1099-INT 4': 8, '1099-MISC 4': 9, '1099-OIF 3': 1.25, '1099-DIV 5': 30,
  }, { asOf: '2026-11-28', shortTerm: 100.5 });
  const b = ytd({ '1099-DIV 1A': 0.1, '1099-DIV 1C': 0.1, '1099-INT 1': 0.2 }, { asOf: '2026-12-01', shortTerm: -40, longTerm: 25 });
  const c = ytd({}, { asOf: '' }); // read, nothing there, no day
  expect(investmentIncome([a, b, c])).toEqual({
    nonQualified: 100.1, qualified: 200, ordinaryDividends: 300.1, capGainDistributions: 50, interest: 10.3, treasuryInterest: 20.2,
    otherOrdinary: 15, // 1 + 2 + 3 + 4 + 5
    shortTerm: 60.5, longTerm: 25, foreignTax: 6.5, withheld: 24, marginInterest: 1.25, section199a: 30, asOf: '2026-11-28',
  });
  expect(investmentIncome([]).asOf).toBe('');
});

test('brackets: the tax at the 10% and 12% lines and above, the next dollar at a line goes to the higher rate', () => {
  close(bracketTax(R.federal.ordinary, 24_800), 2_480); // 24,800 x 10%
  close(bracketTax(R.federal.ordinary, 100_800), 11_600); // 2,480 + 76,000 x 12%
  close(bracketTax(R.federal.ordinary, 100_801), 11_600.22);
  close(bracketTax(R.federal.ordinary, 211_400), 35_932); // 11,600 + 110,600 x 22%
  close(bracketTax(R.federal.ordinary, 800_000), 218_164.5); // 206,583.50 at 768,700 + 31,300 x 37%
  expect(bracketTax(R.federal.ordinary, -5)).toBe(0);
  expect(nextBracket(R.federal.ordinary, 24_799.99).bracket.rate).toBe(0.10);
  expect(nextBracket(R.federal.ordinary, 24_800).bracket.rate).toBe(0.12);
  expect(nextBracket(R.federal.ordinary, 100_800).bracket.rate).toBe(0.22);
  expect(nextBracket(R.federal.ordinary, 2_000_000).index).toBe(6);
});

test('federal: preferential income stacked on top, straddling 98,900 and 613,700', () => {
  close(federalTax(R, 24_800, 0), 2_480);
  // 90,000 ordinary: 2,480 + 65,200 x 12% = 10,304; 20,000 preferential from 90,000 to 110,000: 8,900 at 0%, 11,100 x 15% = 1,665
  close(federalTax(R, 90_000, 20_000), 11_969);
  // a deduction bigger than the ordinary part eats the preferential: total 115,000, all preferential, 16,100 x 15% = 2,415
  close(federalTax(R, -5_000, 120_000), 2_415);
  expect(federalTax(R, -50_000, 10_000)).toBe(0); // never below zero
  // 600,000 ordinary: 116,896 at 512,450 + 87,550 x 35% = 147,538.50; 50,000 on top: 13,700 x 15% + 36,300 x 20% = 9,315
  close(federalTax(R, 600_000, 50_000), 156_853.5);
});

test('NJ by Table B', () => {
  expect(njTax(R, 0)).toBe(0);
  close(njTax(R, 20_000), 280);
  close(njTax(R, 70_000), 1_295); // 2.45% row: 1,715 - 420
  close(njTax(R, 106_500), 3_109.125); // 106,500 x 5.525% - 2,775
  close(njTax(R, 1_200_000), 94_157.5); // 129,000 - 34,842.50
});

test('capital: short and long term net first, the loss limited, the rest carried', () => {
  expect(netCapital(1_500, 2_000, 3_000)).toEqual({ ordinary: 1_500, preferential: 2_000, carryover: 0 });
  expect(netCapital(-2_000, 5_000, 3_000)).toEqual({ ordinary: 0, preferential: 3_000, carryover: 0 }); // a net long-term gain
  expect(netCapital(4_000, -1_000, 3_000)).toEqual({ ordinary: 3_000, preferential: 0, carryover: 0 }); // a net short-term gain
  expect(netCapital(-6_000, 1_000, 3_000)).toEqual({ ordinary: -3_000, preferential: 0, carryover: 2_000 });
});

test('a mix in the 12% bracket: federal 12% of the ordinary part, qualified at 0%, NJ 5.525% of all', () => {
  // ordinary 1,000 non-qualified + 500 interest + 1,500 short-term = 3,000; qualified 2,000
  const t = tax(H1, ytd({ '1099-DIV 1A': 3_000, '1099-DIV 1B': 2_000, '1099-DIV 1C': 1_000, '1099-INT 1': 500 }, { shortTerm: 1_500 }));
  close(t.federal.before, 8_840); // 2,480 + 53,000 x 12%
  close(t.federal.after, 9_200); // 80,800 ordinary: 2,480 + 56,000 x 12%; 2,000 qualified from 80,800 to 82,800 at 0%
  close(t.federal.added, 360);
  expect([t.federal.marginalOrdinary, t.federal.preferentialRate, t.federal.foreignCredit]).toEqual([0.12, 0, 0]);
  close(t.nj.added, 276.25); // 106,500 -> 111,500: 5,000 x 5.525%
  expect(t.nj.marginal).toBe(0.05525);
  close(t.total, 636.25);
  close(t.effectiveRate, 0.12725); // 636.25 / 5,000
  expect(t.room).toEqual({ before22: 20_000, beforePreferential15: 16_100, njNext: 38_500, njNextRate: 0.0637 }); // 100,800 - 80,800; 98,900 - 82,800; 150,000 - 111,500
  close(t.nextDollar.shortTerm, 0.17525);
  expect(t.notes).toEqual([]);
});

test('ordinary bracket edges of the household: exactly 24,800 and exactly 100,800 of taxable income', () => {
  const at24 = tax({ ...H1, grossWages: 57_000 }); // 57,000 - 32,200 = 24,800
  expect(at24.federal.marginalOrdinary).toBe(0.12);
  close(at24.federal.before, 2_480);
  expect(at24.room.before22).toBe(76_000);
  const at100 = tax({ ...H1, grossWages: 133_000 }); // 100,800
  expect(at100.federal.marginalOrdinary).toBe(0.22);
  close(at100.federal.before, 11_600);
  expect(at100.room.before22).toBe(0);
  // one dollar of non-qualified dividends there is all 22%
  close(tax({ ...H1, grossWages: 133_000 }, ytd({ '1099-DIV 1A': 1, '1099-DIV 1C': 1 })).federal.added, 0.22);
});

test('the bump zone: a short-term dollar costs 12% and pushes a qualified dollar from 0% to 15%', () => {
  // 128,000 wages, no dependents: 95,800 taxable; + 2,000 short-term = 97,800 ordinary; 4,000 qualified from 97,800 to
  // 101,800: 1,100 at 0%, 2,900 x 15% = 435; federal 240 + 435 = 675
  const t = tax({ ...H1, grossWages: 128_000, njDependents: 0 }, ytd({ '1099-DIV 1A': 4_000, '1099-DIV 1B': 4_000 }, { shortTerm: 2_000 }));
  close(t.federal.added, 675);
  expect([t.federal.marginalOrdinary, t.federal.preferentialRate]).toEqual([0.12, 0.15]);
  expect(t.room.before22).toBe(3_000);
  expect(t.room.beforePreferential15).toBe(0);
  close(t.nj.added, 331.5); // 126,000 -> 132,000 at 5.525%
  close(t.nextDollar.shortTerm, 0.32525); // 12% + 15% + 5.525%
});

test('a net capital loss: -3,000 against federal ordinary income, nothing for NJ, one more short-term dollar costs nothing', () => {
  // -6,000 short + 1,000 long = -5,000 net: -3,000 federal (2,000 carried), NJ counts a net loss as zero
  const t = tax(H1, ytd({}, { shortTerm: -6_000, longTerm: 1_000 }));
  close(t.federal.added, -360); // 77,800 -> 74,800 at 12%
  expect(t.nj.added).toBe(0);
  close(t.total, -360);
  expect(t.effectiveRate).toBeNull();
  expect(t.room.before22).toBe(26_000);
  expect(t.nextDollar.shortTerm).toBe(0);
});

test('long-term gain only: 0% federal under 98,900, NJ taxes it as income', () => {
  // 10,000 long-term + 500 capital gain distributions from 77,800 to 88,300: 0%; NJ 10,500 x 5.525% = 580.125
  const t = tax(H1, ytd({ '1099-DIV 2': 500 }, { longTerm: 10_000 }));
  close(t.federal.added, 0);
  close(t.nj.added, 580.125);
  close(t.effectiveRate, 0.05525);
  expect(t.room.beforePreferential15).toBe(10_600);
  expect(t.room.before22).toBe(23_000); // the ordinary income did not move
});

test('Treasury interest: federal only; the other ordinary boxes count for both', () => {
  // federal (2,000 + 1,000) x 12% = 360; NJ 1,000 x 5.525% = 55.25
  const t = tax(H1, ytd({ '1099-INT 3': 2_000, '1099-MISC 3': 1_000 }));
  close(t.federal.added, 360);
  close(t.nj.added, 55.25);
});

test('foreign tax: all of it up to 600 is a credit; over 600 the credit stops at 600 and asks for Form 1116', () => {
  // 10,000 non-qualified: 77,800 -> 87,800 at 12% = 1,200
  const over = tax(H1, ytd({ '1099-DIV 1A': 10_000, '1099-DIV 1C': 10_000, '1099-DIV 7': 800 }));
  close(over.federal.foreignCredit, 600);
  close(over.federal.added, 600); // 1,200 - 600
  expect(over.notes).toEqual(['form-1116']);
  const under = tax(H1, ytd({ '1099-DIV 1A': 10_000, '1099-DIV 1C': 10_000, '1099-DIV 7': 200, '1099-INT 6': 100 }));
  close(under.federal.foreignCredit, 300);
  close(under.federal.added, 900);
  expect(under.notes).toEqual([]);
  close(under.nj.added, 552.5); // no NJ credit: 10,000 x 5.525%
});

test('an itemized deduction replaces the standard one', () => {
  // 110,000 - 40,000 = 70,000: 2,480 + 45,200 x 12% = 7,904; 1,000 non-qualified adds 120
  const t = tax({ ...H1, deduction: { kind: 'itemized', amount: 40_000 } }, ytd({ '1099-DIV 1A': 1_000, '1099-DIV 1C': 1_000 }));
  close(t.federal.before, 7_904);
  close(t.federal.added, 120);
  expect(t.room.before22).toBe(29_800); // 100,800 - 71,000
});

test('a 401(k) deferral: more room, the same tax added while it stays in one bracket; other pre-tax lowers federal only', () => {
  const income = ytd({ '1099-DIV 1A': 3_000, '1099-DIV 1B': 2_000, '1099-DIV 1C': 1_000, '1099-INT 1': 500 }, { shortTerm: 1_500 });
  const base = tax(H1, income);
  const k = tax({ ...H1, pretax401k: 10_000 }, income);
  close(k.federal.before, 7_640); // 67,800 taxable: 2,480 + 43,000 x 12%
  close(k.federal.added, base.federal.added);
  close(k.nj.added, base.nj.added);
  expect(k.room).toEqual({ before22: 30_000, beforePreferential15: 26_100, njNext: 48_500, njNextRate: 0.0637 }); // each 10,000 more
  const other = tax({ ...H1, otherPretax: 5_000 }, income);
  expect(other.room.before22).toBe(25_000);
  expect(other.room.njNext).toBe(base.room.njNext); // NJ taxes health, HSA, FSA deductions
});

test('zero income: nothing added, the room of the wages alone', () => {
  const t = tax(H1);
  expect([t.federal.added, t.nj.added, t.total]).toEqual([0, 0, 0]);
  expect(t.effectiveRate).toBeNull();
  expect(t.room).toEqual({ before22: 23_000, beforePreferential15: 21_100, njNext: 43_500, njNextRate: 0.0637 });
  close(t.nextDollar.shortTerm, 0.17525);
  expect(t.notes).toEqual([]);
});

test('taxable income never below zero: no wages, the deduction and the exemptions take their part, no credit without tax', () => {
  // federal: -32,200 + 10,000 qualified = 0 taxable; NJ: -2,000 - 3,000 + 10,000 = 5,000 x 1.4% = 70
  const t = tax({ ...DEFAULT_HOUSEHOLD, grossWages: 0 }, ytd({ '1099-DIV 1A': 10_000, '1099-DIV 1B': 10_000, '1099-DIV 7': 50 }));
  expect([t.federal.before, t.federal.after, t.federal.foreignCredit]).toEqual([0, 0, 0]);
  close(t.nj.added, 70);
  close(t.nextDollar.shortTerm, 0.014); // the deduction is not used up: federal 0
});

test('NIIT only as a note, over 250,000 modified AGI', () => {
  // 300,000 wages: 267,800 taxable at 24%; 1,000 non-qualified adds 240; NJ 296,500 -> 297,500 at 6.37% = 63.70
  const t = tax({ ...H1, grossWages: 300_000 }, ytd({ '1099-DIV 1A': 1_000, '1099-DIV 1C': 1_000 }));
  close(t.federal.added, 240);
  close(t.nj.added, 63.7);
  expect(t.notes).toEqual(['niit']);
});

test('Section 199A: 20% of box 5 comes off the federal taxable income, never off New Jersey, at most 20% of the ordinary part', () => {
  const reit = (amount: number, box5: number) => ytd({ '1099-DIV 1A': amount, '1099-DIV 1C': amount, '1099-DIV 5': box5 });
  // the default household: 125,000 wages, federal taxable 92,800 (12%); 3,000 of REIT dividends = 360 without the
  // deduction, 2,400 x 12% = 288 with 600 off
  const d = tax(DEFAULT_HOUSEHOLD, reit(3_000, 3_000));
  close(d.federal.added, 288);
  close(d.nj.added, tax(DEFAULT_HOUSEHOLD, reit(3_000, 0)).nj.added);
  close(tax(DEFAULT_HOUSEHOLD, reit(3_000, 0)).federal.added, 360);
  // 200,000 wages, federal taxable 167,800 (22%): box 5 = 1,000 takes 200 off, the tax drops 44
  const h22: Household = { ...DEFAULT_HOUSEHOLD, grossWages: 200_000 };
  close(tax(h22, reit(1_000, 0)).federal.added - tax(h22, reit(1_000, 1_000)).federal.added, 44);
  // the limit: 30,000 wages leave -2,200 after the deduction, so 3,000 of dividends make 800 of taxable income and the
  // deduction is 20% of 800 = 160: 640 x 10% = 64
  close(tax({ ...DEFAULT_HOUSEHOLD, grossWages: 30_000 }, reit(3_000, 3_000)).federal.added, 64);
});
