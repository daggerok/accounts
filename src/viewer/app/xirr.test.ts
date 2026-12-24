/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { packCloses } from '../../shared/closes';
import { moneyXirr, perYear, portfolioMoney, sameMoneyXirr, xirr } from './xirr';

const put = (date: string, usd: number) => ({ date, net: -usd });
const got = (date: string, usd: number) => ({ date, net: usd });

test('one deposit held exactly a year: 1000 -> 1100 is 10% a year', () => {
  const x = xirr([put('2025-01-01', 1000), got('2026-01-01', 1100)])!;
  expect(x.pct).toBeCloseTo(10, 6);
  expect(x).toMatchObject({ annual: true, days: 365 });
});

test('two years: 1000 -> 1210 over 730 days is 10% a year, not 21%', () => {
  expect(xirr([put('2025-01-01', 1000), got('2027-01-01', 1210)])!.pct).toBeCloseTo(10, 6);
});

test('deposits and a withdrawal, reconciled by hand at 10%', () => {
  // 1000 for two years = 1210, 500 for one year = 550, less 200 taken out a year before the end = 220: 1210 + 550 - 220 = 1540
  const x = xirr([put('2025-01-01', 1000), put('2026-01-01', 500), got('2026-01-01', 200), got('2027-01-01', 1540)])!;
  expect(x.pct).toBeCloseTo(10, 6);
  // the spreadsheet example of XIRR: 37.34% a year
  const sheet = xirr([put('2008-01-01', 10000), got('2008-03-01', 2750), got('2008-10-30', 4250), got('2009-02-15', 3250), got('2009-04-01', 2750)])!;
  expect(sheet.pct).toBeCloseTo(37.3362535, 5);
});

test('under a year: the return of the days, not a yearly rate', () => {
  expect(xirr([put('2026-01-01', 1000), got('2026-04-11', 1050)])).toMatchObject({ annual: false, days: 100 });
  expect(xirr([put('2026-01-01', 1000), got('2026-04-11', 1050)])!.pct).toBeCloseTo(5, 6);
  // three days with +20% stay 20%, whatever that is a year
  expect(xirr([put('2026-01-01', 1000), got('2026-01-04', 1200)])!.pct).toBeCloseTo(20, 6);
  // a year that began on a weekend has a few days less and is still a year
  expect(xirr([put('2026-01-01', 1000), got('2026-12-28', 1100)])!.annual).toBe(true);
  expect(xirr([put('2026-01-01', 1000), got('2026-12-26', 1100)])!.annual).toBe(false);
});

test('a loss is negative, no change is 0, a total loss is -100%', () => {
  expect(xirr([put('2025-01-01', 1000), got('2026-01-01', 750)])!.pct).toBeCloseTo(-25, 6);
  expect(xirr([put('2025-01-01', 1000), got('2026-01-01', 1000)])!.pct).toBeCloseTo(0, 9);
  expect(xirr([put('2025-01-01', 1000), got('2026-01-01', 0)])).toEqual({ pct: -100, annual: true, days: 365 });
});

test('no solution: nothing put in, no time, nothing at all, or two rates that both fit', () => {
  expect(xirr([])).toBeNull();
  expect(xirr([got('2025-01-01', 1000), got('2026-01-01', 1000)])).toBeNull();
  expect(xirr([put('2025-01-01', 1000), got('2025-01-01', 1100)])).toBeNull();
  // -1000 + 2300 / (1 + r) - 1320 / (1 + r)^2 = 0 at both 10% and 20%
  expect(xirr([put('2025-01-01', 1000), got('2026-01-01', 2300), put('2027-01-01', 1320)])).toBeNull();
});

test('the order of the flows and a flow of 0 before the first money change nothing', () => {
  const a = [put('2025-01-01', 1000), put('2025-07-01', 500), got('2026-01-01', 1600)];
  const x = xirr(a)!;
  expect(xirr(a.slice().reverse())).toEqual(x);
  expect(xirr([put('2024-01-01', 0), ...a])).toEqual(x);
});

test('perYear: 21% over two years is 10% a year', () => expect(perYear(21, 730)).toBeCloseTo(10, 9));

const points = [{ date: '2025-01-01', value: 1000 }, { date: '2025-07-02', value: 1700 }, { date: '2026-01-01', value: 1800 }];
const flows = [{ date: '2025-01-01', net: 1000 }, { date: '2025-07-02', net: 500 }];

test('portfolioMoney: the first balance and each deposit are put in (minus), a withdrawal comes back (plus)', () => {
  expect(portfolioMoney(points, flows, '2025-01-01')).toEqual({ money: [put('2025-01-01', 1000), put('2025-07-02', 500)], end: { date: '2026-01-01', value: 1800 } });
  // from a day with a balance: that balance is the start and the flow of the day itself is already in it
  expect(portfolioMoney(points, flows.concat({ date: '2025-10-01', net: -100 }), '2025-07-02')).toEqual({ money: [put('2025-07-02', 1700), got('2025-10-01', 100)], end: { date: '2026-01-01', value: 1800 } });
  // from a day with none: the last balance before it, and every flow after that balance
  expect(portfolioMoney(points, flows, '2025-03-01')).toEqual(portfolioMoney(points, flows, '2025-01-01'));
  // younger than the period: its first balance
  expect(portfolioMoney(points, flows, '2024-03-01')).toEqual(portfolioMoney(points, flows, '2025-01-01'));
  expect(portfolioMoney(points, flows, '2026-01-01')).toBeNull();
  expect(moneyXirr(portfolioMoney(points, flows, '2025-01-01')!)!.pct).toBeGreaterThan(20);
});

test('the XIRR of a period keeps the move after a first day with no balance: Friday 1000, Monday 1030 is 3%', () => {
  const pts = [{ date: '2026-10-30', value: 1000 }, { date: '2026-11-02', value: 1030 }, { date: '2026-12-01', value: 1030 }];
  expect(moneyXirr(portfolioMoney(pts, [], '2026-11-01')!)!.pct).toBeCloseTo(3, 9);
});

test('sameMoneyXirr: the same dates and amounts at the closes of the index', () => {
  const spy = packCloses([{ date: '2025-01-01', close: 100 }, { date: '2025-07-02', close: 125 }, { date: '2026-01-01', close: 150 }])!;
  const money = portfolioMoney(points, flows, '2025-01-01')!;
  // 10 units at 100 and 4 at 125: 14 x 150 = 2100
  expect(sameMoneyXirr(money, spy)!.pct).toBeCloseTo(xirr([put('2025-01-01', 1000), put('2025-07-02', 500), got('2026-01-01', 2100)])!.pct, 9);
  expect(sameMoneyXirr(money, undefined)).toBeNull();
  expect(sameMoneyXirr(money, packCloses([{ date: '2025-01-01', close: 100 }, { date: '2026-01-01', close: 150 }])!)).toBeNull(); // no close on the deposit's day
  // 1300 taken out where the index would have had 1250
  expect(sameMoneyXirr({ money: [put('2025-01-01', 1000), got('2025-07-02', 1300)], end: { date: '2026-01-01', value: 5 } }, spy)).toBeNull();
});
