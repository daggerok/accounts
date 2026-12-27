/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { DividendHistory, DividendRow } from '../../shared/dividend-history';
import type { Dataset, Position } from '../../shared/model';
import { fdYield, yieldOnCost, yieldOnCostTotal } from './dividend-columns';
import { yieldRate } from './dividends';
import { dripGap, dripMin, payoutParts } from './drip';
import { incomeIn } from './income';
import { mergePositions } from './merge';
import { withRegular } from './payout-type';

// a special dividend is paid once: it is never counted as the dividend that repeats (made-up tickers and amounts)
const pos = (extra: Partial<Position> = {}): Position => ({ account: 'X00001111', kind: 'position', symbol: 'DEMO', description: 'Demo', fields: {}, quantity: 10, lastPrice: 100, costBasisPerShare: 50, costBasisTotal: 500, dividendAmount: 20, paymentFrequency: 'Quarterly', payDate: '2026-12-04', ...extra });
const row = (payDate: string, amount: number, type = 'Regular'): DividendRow => ({ exDate: '', payDate, amount, type });
const ds = (ps: Position[]): Dataset => ({ positions: ps } as Dataset);
const marked = (p: Position, h: DividendHistory): Position => withRegular(ds([p]), h)!.positions[0]!;
const newest: DividendHistory = { DEMO: [row('2026-12-04', 20, 'Special'), row('2026-11-06', 1), row('2026-08-07', 1)] };
const oneDay: DividendHistory = { DEMO: [row('2026-12-04', 20, 'Special'), row('2026-12-04', 1), row('2026-09-04', 1)] };

test('income counts a special once and steps the regular dividend, paid and coming split as before', () => {
  // the special as the newest row: the regular steps go from their own day
  expect(incomeIn([pos()], '2026-10-01', '2027-03-31', '2026-12-10', newest)).toEqual({ paid: 210, coming: 10, total: 220 });
  // special and regular on one day: both are paid that day
  expect(incomeIn([pos()], '2026-09-01', '2027-03-31', '2026-12-10', oneDay)).toEqual({ paid: 220, coming: 10, total: 230 });
  // a monthly payer
  expect(incomeIn([pos({ paymentFrequency: 'Monthly' })], '2026-12-01', '2027-02-28', '2026-12-10', newest)).toEqual({ paid: 210, coming: 20, total: 230 });
  // no history: every step pays Fidelity's amount, as before
  expect(incomeIn([pos()], '2026-10-01', '2027-03-31', '2026-12-10')).toEqual({ paid: 200, coming: 200, total: 400 });
});

test('yields and DRIP take the regular dividend of a special one', () => {
  for (const h of [newest, oneDay]) {
    const p = marked(pos(), h);
    expect(p.nextRegular).toBe(1);
    expect([fdYield(p), yieldOnCost(p), yieldOnCostTotal([p]), yieldRate(p)]).toEqual([4, 8, 8, 4]);
    // $0.10 buys 0.001 share: 0.1 share of $1 a payment, plus the margin
    expect(dripMin(p)!.shares).toBe(0.101);
    expect(dripGap(p)!.shares).toBe(-9.899);
    // the payout of an upcoming row is the special, its DRIP the regular one
    const [part] = payoutParts([p], [{ number: 'X00001111' } as never], { ...p, shares: 10 });
    expect([part!.payout, part!.drip!.shares]).toEqual([200, -9.899]);
    // a merged line keeps it
    expect(fdYield(mergePositions([p, { ...p, account: 'X00002222' }], [])[0]!)).toBe(4);
  }
  // Fidelity's own yearly rate stays
  expect(yieldRate(marked(pos({ distRate: 9 }), newest))).toBe(9);
  // a monthly payer
  expect(fdYield(marked(pos({ paymentFrequency: 'Monthly' }), newest))).toBe(12);
});

test('a special with no regular dividend known: no forward yield and no DRIP', () => {
  const p = marked(pos(), { DEMO: [row('2026-12-04', 20, 'Special')] });
  expect([p.nextRegular, fdYield(p), yieldRate(p), dripMin(p), dripGap(p)]).toEqual([0, undefined, undefined, null, null]);
});

test('no history, another ticker or a regular dividend: the dataset stays the same object', () => {
  const all = ds([pos()]);
  expect(withRegular(all, undefined)).toBe(all);
  expect(withRegular(all, { NONE: [row('2026-12-04', 20, 'Special')] })).toBe(all);
  const regular = ds([pos({ dividendAmount: 1, payDate: '2026-11-06' })]);
  expect(withRegular(regular, newest)).toBe(regular);
  expect(dripMin(all.positions[0]!)!.shares).toBe(0.006);
  expect(withRegular(null, newest)).toBeNull();
});
