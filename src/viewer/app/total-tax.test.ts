/// <reference types="bun" />
/// <reference lib="esnext" />
// The Total Tax Summary: the pay frequency from the pay dates, the full year carried on, the withholding, the child tax
// credit, owed or refund. Made-up amounts only
import { expect, test } from 'bun:test';
import type { PayYear } from '../../shared/adp/workforce';
import { RULES_2026 } from '../../shared/tax-rules-2026';
import { DEFAULT_SETTINGS } from './tax-household';
import { investmentIncome } from './taxes';
import { childCredit, totalCard, dayOfYear, payCountRange, payDatesLeft, payFrequency, projectPay, scaleUsd, totalAddsUp, totalTax, withholding } from './total-tax';

const pay = (patch: Partial<PayYear> = {}): PayYear => ({
  year: '2026', lastPayDate: '2026-11-27', payDates: 24, readPayDate: '2026-11-27', wages: 72_000, federalTax: 4_800, socialSecurityTax: 4_464, medicareTax: 1_044,
  stateTax: 1_920, stateDisabilityTax: 0, familyLeaveTax: 0, stateUnemploymentTax: 0, otherTaxes: 0, taxes: { 'Federal Income Tax': 4_800, 'NJ State Income Tax': 1_920 },
  pretax401k: 4_800, roth401k: 0, otherPretax: 2_400, asOf: '2026-12-01T10:00:00Z', ...patch,
});

test('the pay dates a frequency allows by the newest pay date', () => {
  expect(dayOfYear('2026-01-01')).toBe(1);
  expect(dayOfYear('2026-11-27')).toBe(331);
  expect(payCountRange('biweekly', '2026-11-27')).toEqual([23, 24]);
  expect(payCountRange('weekly', '2026-11-27')).toEqual([47, 48]);
  expect(payCountRange('semimonthly', '2026-11-30')).toEqual([21, 22]);
  expect(payCountRange('monthly', '2026-11-30')).toEqual([11, 11]);
});

test('the pay frequency from the pay dates; two that fit: last year decides, else none', () => {
  expect(payFrequency(24, '2026-11-27')).toBe('biweekly');
  expect(payFrequency(48, '2026-11-27')).toBe('weekly');
  expect(payFrequency(22, '2026-11-30')).toBe('semimonthly');
  expect(payFrequency(11, '2026-11-30')).toBe('monthly');
  // one adjustment statement on a day of its own
  expect(payFrequency(25, '2026-11-27')).toBe('biweekly');
  // two pay dates by January 16: weekly, every two weeks or twice a month
  expect(payFrequency(2, '2026-01-16')).toBeNull();
  expect(payFrequency(2, '2026-01-16', 26)).toBe('biweekly');
  expect(payFrequency(2, '2026-01-16', 24)).toBe('semimonthly');
  expect(payFrequency(2, '2026-01-16', 10)).toBeNull();
  // a start during the year: fewer dates than any frequency allows
  expect(payFrequency(10, '2026-11-27')).toBeNull();
});

test('the pay dates left until December 31', () => {
  expect(payDatesLeft('biweekly', '2026-11-27')).toBe(2); // Dec 11, Dec 25
  expect(payDatesLeft('weekly', '2026-11-27')).toBe(4); // Dec 4, 11, 18, 25
  expect(payDatesLeft('semimonthly', '2026-11-30')).toBe(2);
  expect(payDatesLeft('semimonthly', '2026-11-13')).toBe(3); // the 15th paid early on a Friday
  expect(payDatesLeft('semimonthly', '2026-12-15')).toBe(1);
  expect(payDatesLeft('semimonthly', '2026-12-31')).toBe(0);
  expect(payDatesLeft('monthly', '2026-11-30')).toBe(1);
});

test('a YTD amount carried on at its average per pay date, to the cent', () => {
  expect(scaleUsd(72_000, 24, 2)).toBe(78_000);
  expect(scaleUsd(100, 3, 1)).toBe(133.33);
  expect(scaleUsd(0.1, 3, 0)).toBe(0.1);
});

test('the full year of a pay year: projected, complete, unknown, stale', () => {
  const p = projectPay(pay(), null, '2026-12-05');
  expect([p.kind, p.frequency, p.done, p.left]).toEqual(['projected', 'biweekly', 24, 2]);
  expect([p.pay!.wages, p.pay!.pretax401k, p.pay!.otherPretax, p.pay!.federalTax, p.pay!.stateTax, p.pay!.payDates]).toEqual([78_000, 5_200, 2_600, 5_200, 2_080, 26]);
  expect(p.pay!.taxes).toEqual({ 'Federal Income Tax': 5_200, 'NJ State Income Tax': 2_080 });
  // a year that is over: the full year is the year's pay statements
  expect(projectPay(pay({ year: '2025' }), null, '2026-01-10').kind).toBe('complete');
  expect(projectPay(pay({ lastPayDate: '2026-12-31', readPayDate: '2026-12-31', payDates: 24 }), null, '2026-12-31')).toMatchObject({ kind: 'complete', frequency: 'semimonthly', left: 0 });
  expect(projectPay(pay({ payDates: 2, lastPayDate: '2026-01-16', readPayDate: '2026-01-16' }), null, '2026-01-20')).toMatchObject({ kind: 'unknown', pay: null });
  expect(projectPay(pay({ payDates: 2, lastPayDate: '2026-01-16', readPayDate: '2026-01-16' }), pay({ year: '2025', payDates: 26 }), '2026-01-20').kind).toBe('projected');
  expect(projectPay(pay({ readPayDate: '2026-11-13' }), null, '2026-12-05')).toMatchObject({ kind: 'stale', pay: null });
});

test('withholding from cents', () => {
  expect(withholding({ federalTax: 0.1, stateTax: 0.3 }, 0.2)).toEqual({ federalAdp: 0.1, federalFidelity: 0.2, federal: 0.3, nj: 0.3 });
  expect(withholding(null, 5)).toEqual({ federalAdp: 0, federalFidelity: 5, federal: 5, nj: 0 });
});

test('the child tax credit: the phase-out steps, up to the tax, the refundable rest', () => {
  // 2 x 2,200; 10 steps of 1,000 over 400,000, then one more for a cent over
  expect(childCredit(RULES_2026, 2, 410_000, 10_000, 300_000)).toEqual({ credit: 3_900, nonRefundable: 3_900, refundable: 0 });
  expect(childCredit(RULES_2026, 2, 410_000.01, 10_000, 300_000).credit).toBe(3_850);
  // the tax uses 1,000; the rest refundable up to 1,700 a child and 15% of the earned income over 2,500
  expect(childCredit(RULES_2026, 2, 50_000, 1_000, 50_000)).toEqual({ credit: 4_400, nonRefundable: 1_000, refundable: 3_400 });
  expect(childCredit(RULES_2026, 2, 12_500, 0, 12_500)).toEqual({ credit: 4_400, nonRefundable: 0, refundable: 1_500 });
  expect(childCredit(RULES_2026, 0, 50_000, 1_000, 50_000)).toEqual({ credit: 0, nonRefundable: 0, refundable: 0 });
});

// The worked example, by hand (2026 rules, MFJ, standard deduction 32,200, two children under 17, two NJ dependents):
// pay to Nov 27, 24 pay dates every two weeks: wages 72,000, pre-tax 401(k) 4,800, other pre-tax 2,400, federal withheld
// 4,800, NJ withheld 1,920; Fidelity: 1,000 of qualified dividends (1099-DIV 1a = 1b), 10 of federal withheld.
// YTD federal: wages 72,000 - 4,800 - 2,400 = 64,800; ordinary taxable 64,800 - 32,200 = 32,600: 10% x 24,800 = 2,480
//   + 12% x 7,800 = 936 -> 3,416.00; the dividends sit at 0% (33,600 of taxable income is under 98,900). Child credit
//   4,400: 3,416 lowers the tax to 0, the rest 984 is refundable (under 2 x 1,700 and 15% x (64,800 - 2,500)).
//   Paid 4,800 + 10 = 4,810, so 0 - 4,810 - 984 = -5,794.00, a refund
// YTD NJ: 72,000 - 4,800 = 67,200 - exemptions 2 x 1,000 + 2 x 1,500 = 62,200 + dividends 1,000 = 63,200:
//   2.45% x 63,200 - 420 = 1,128.40; withheld 1,920 -> -791.60. Total -6,585.60
// Full year: 2 more pay dates (Dec 11, Dec 25), each amount x 26 / 24: wages 78,000, 401(k) 5,200, other 2,600, federal
//   withheld 5,200, NJ 2,080. Federal: 70,200 - 32,200 = 38,000: 2,480 + 12% x 13,200 = 1,584 -> 4,064.00; the credit
//   lowers it to 0, refundable 336; paid 5,210 -> -5,546.00. NJ: 72,800 - 5,000 + 1,000 = 68,800: 2.45% x 68,800 - 420 =
//   1,265.60; withheld 2,080 -> -814.40. Total -6,360.40
test('the worked example: YTD and the full year, owed or refund, the parts add up', () => {
  const income = investmentIncome([{ asOf: '2026-12-01', boxes: { '1099-DIV 1A': 1_000, '1099-DIV 1B': 1_000, '1099-DIV 4': 10 }, shortTerm: null, longTerm: null }]);
  const settings = { ...DEFAULT_SETTINGS, children: 2, njDependents: 2 };
  const ytd = totalTax(RULES_2026, settings, pay(), income);
  expect(ytd.federal).toEqual({ wages: 64_800, deduction: 32_200, tax: 3_416, foreignCredit: 0, childCredit: 3_416, taxAfterCredits: 0, withheldAdp: 4_800, withheldFidelity: 10, withheld: 4_810, refundableChildCredit: 984, balance: -5_794 });
  expect(ytd.nj).toEqual({ wages: 67_200, exemptions: 5_000, tax: 1_128.4, withheld: 1_920, balance: -791.6 });
  expect(ytd.balance).toBe(-6_585.6);
  expect(totalAddsUp(ytd)).toBe(true);
  const year = totalTax(RULES_2026, settings, projectPay(pay(), null, '2026-12-05').pay, income);
  expect([year.federal.wages, year.federal.tax, year.federal.childCredit, year.federal.refundableChildCredit, year.federal.withheld, year.federal.balance]).toEqual([70_200, 4_064, 4_064, 336, 5_210, -5_546]);
  expect([year.nj?.wages, year.nj?.tax, year.nj?.withheld, year.nj?.balance, year.balance]).toEqual([72_800, 1_265.6, 2_080, -814.4, -6_360.4]);
  expect(totalAddsUp(year)).toBe(true);
  // no children: the whole federal tax is owed against the withholding: 3,416 - 4,810 = -1,394.00
  const none = totalTax(RULES_2026, { ...settings, children: 0 }, pay(), income);
  expect([none.federal.childCredit, none.federal.refundableChildCredit, none.federal.balance, none.balance]).toEqual([0, 0, -1_394, -2_185.6]);
});

test('income tax withheld for another state: no New Jersey number, the balance is the federal one', () => {
  const income = investmentIncome([]);
  // the state column holds both states: 1,920 of New Jersey and 600 of New York
  const two = pay({ stateTax: 2_520, taxes: { 'Federal Income Tax': 4_800, 'NJ State Income Tax': 1_920, 'NY State Income Tax': 600 } });
  const v = totalTax(RULES_2026, DEFAULT_SETTINGS, two, income);
  const one = totalTax(RULES_2026, DEFAULT_SETTINGS, pay(), income);
  expect([v.nj, v.otherStates, v.balance]).toEqual([null, ['NY State Income Tax'], v.federal.balance]);
  expect(v.federal).toEqual(one.federal);
  expect(totalAddsUp(v)).toBe(true);
  expect([one.otherStates, one.nj?.withheld]).toEqual([[], 1_920]);
});

test('a typed amount in Settings stays as typed in both views; other household wages count with no withholding', () => {
  const income = investmentIncome([]);
  const settings = { ...DEFAULT_SETTINGS, children: 0, grossWages: 100_000, typed: ['grossWages' as const], otherWages: 10_000 };
  const ytd = totalTax(RULES_2026, settings, pay(), income);
  const year = totalTax(RULES_2026, settings, projectPay(pay(), null, '2026-12-05').pay, income);
  // 100,000 + 10,000 - the 401(k) and other pre-tax of each view
  expect(ytd.federal.wages).toBe(110_000 - 4_800 - 2_400);
  expect(year.federal.wages).toBe(110_000 - 5_200 - 2_600);
  expect([ytd.federal.withheld, year.federal.withheld]).toEqual([4_800, 5_200]);
});

test('the card of a year: both views from the store, last year for the frequency; no pay of the year, nothing', () => {
  const income = investmentIncome([]);
  const store = { version: 1 as const, at: '2026-12-01T10:00:00Z', years: [pay({ payDates: 2, lastPayDate: '2026-01-16', readPayDate: '2026-01-16' }), pay({ year: '2025', payDates: 26 })], w2: [] };
  const c = totalCard(RULES_2026, DEFAULT_SETTINGS, store, '2026', income, '2026-01-20');
  expect([c.projection?.kind, c.projection?.frequency, !!c.ytd, !!c.full]).toEqual(['projected', 'biweekly', true, true]);
  const alone = totalCard(RULES_2026, DEFAULT_SETTINGS, { ...store, years: [store.years[0]!] }, '2026', income, '2026-01-20');
  expect([alone.projection?.kind, !!alone.ytd, alone.full]).toEqual(['unknown', true, null]);
  expect(totalCard(RULES_2026, DEFAULT_SETTINGS, store, '2024', income, '2026-01-20')).toEqual({ pay: null, projection: null, ytd: null, full: null });
});

test('the carried-on 401(k) deferrals stop at the 402(g) limit', () => {
  const at = (patch: Partial<PayYear>) => projectPay(pay({ lastPayDate: '2026-11-30', readPayDate: '2026-11-30', payDates: 22, ...patch }), pay({ year: '2025', payDates: 24 }), '2026-12-05').pay!;
  // 22 of 24 pay dates, 23,800 so far: the plain scale would be 25,963.64
  expect(at({ pretax401k: 23_800 }).pretax401k).toBe(24_500);
  // maxed at pay date 12 of 24: the plain scale would be 49,000
  expect(at({ pretax401k: 24_500, payDates: 12, lastPayDate: '2026-06-30', readPayDate: '2026-06-30' }).pretax401k).toBe(24_500);
  // already over the limit: stays as it is
  expect(at({ pretax401k: 30_000 }).pretax401k).toBe(30_000);
  // pre-tax and Roth share the one limit
  const both = at({ pretax401k: 20_000, roth401k: 3_800 });
  expect(both.pretax401k + both.roth401k).toBeCloseTo(24_500, 1);
});
