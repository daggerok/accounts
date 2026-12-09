/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { describe, expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { addMonths } from '../../shared/dates';
import { asDivSize, asDivSorts, asDivWindow, divChips, divSizeOf, payDatesIn, perPayment, periodBounds, setDivSize, sortDividends, toggleDivChip, toggleDivSort, upcomingDividends, weightedRate, windowEnd, yieldNote } from './dividends';
import { incomeIn } from './income';

const STEPS: Record<string, number> = { Monthly: 1, Quarterly: 3, 'Semi-annually': 6, Annually: 12 };

const allPayDates = (payDate: string, step: number | undefined, from: string, to: string): string[] =>
  (step ? Array.from({ length: 2 * Math.ceil(24 / step) + 1 }, (_, i) => addMonths(payDate, (i - Math.ceil(24 / step)) * step)) : [payDate]).filter((d) => d >= from && d <= to);

test('a weekly payer counts every week: 4 pay dates in December, the quarter 13 payments', () => {
  const weekly = { days: 7 };
  expect(payDatesIn('2026-12-12', weekly, '2026-12-01', '2026-12-31')).toEqual(['2026-12-05', '2026-12-12', '2026-12-19', '2026-12-26']);
  const pos: Position = { account: 'A', kind: 'position', symbol: 'X', description: '', dividendAmount: 0.1, quantity: 100, payDate: '2026-12-12', paymentFrequency: 'Weekly', fields: {} };
  expect(incomeIn([pos], '2026-12-01', '2026-12-31', '2026-12-08')).toEqual({ paid: 10, coming: 30, total: 40 });
  expect(incomeIn([pos], '2026-10-02', '2026-12-31', '2026-12-08').total).toBe(130);
  expect(perPayment({ ...pos, dividendAmount: undefined, estAnnualIncome: 520 })).toBe(0.1);
});

test('upcomingDividends: one row per symbol across accounts, shares summed, earlier ex-date kept', () => {
  const pos = (account: string, exDate: string, quantity: number): Position => ({ account, kind: 'position', symbol: 'X', description: '', dividendAmount: 1, quantity, exDate, fields: {} });
  const rows = upcomingDividends([pos('A', '2026-11-28', 3), pos('B', '2026-11-26', 2)], '2026-11-24');
  expect(rows).toHaveLength(1);
  expect(rows[0]!.shares).toBe(5);
  expect(rows[0]!.exDate).toBe('2026-11-26');
});

test('upcoming dividends look ahead to the end of the month or quarter, or one or three months, MTD by default', () => {
  expect(windowEnd('2026-11-24', 'MTD')).toBe('2026-11-30');
  expect(windowEnd('2026-11-24', '1M')).toBe('2026-12-24');
  expect(windowEnd('2026-11-24', 'QTD')).toBe('2026-12-31');
  expect(windowEnd('2026-11-24', '1Q')).toBe('2027-02-24');
  expect(windowEnd('2027-01-05', 'QTD')).toBe('2027-03-31');
  expect(asDivWindow('QTD')).toBe('QTD');
  expect(asDivWindow('30D')).toBe('MTD');
  // the names of 2026-12-02, kept in old prefs
  expect(asDivWindow('DTM')).toBe('MTD');
  expect(asDivWindow('QTD')).toBe('QTD');
  expect(asDivWindow('MTD')).toBe('MTD');
  expect(asDivWindow('QTD')).toBe('QTD');
  expect(asDivWindow('3M')).toBe('1Q'); // the name before 1Q, kept in old prefs
  const pos = (symbol: string, exDate: string): Position => ({ account: 'A', kind: 'position', symbol, description: '', quantity: 1, exDate, fields: {} });
  const ps = [pos('NOV', '2026-11-28'), pos('DEC', '2026-12-10'), pos('FEB', '2027-02-01')];
  expect(upcomingDividends(ps, '2026-11-24', windowEnd('2026-11-24', 'MTD')).map((p) => p.symbol)).toEqual(['NOV']);
  expect(upcomingDividends(ps, '2026-11-24', windowEnd('2026-11-24', '1Q')).map((p) => p.symbol)).toEqual(['NOV', 'DEC', 'FEB']);
});

describe('payDatesIn: only the pay dates inside the period, the same ones the full list of steps gives', () => {
  test('a monthly payer over the year window', () => {
    expect(payDatesIn('2026-11-15', 1, '2026-01-01', '2026-12-31')).toEqual(Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}-15`));
  });
  test('an annual payer over the quarter window', () => {
    expect(payDatesIn('2025-11-15', 12, '2026-10-01', '2026-12-31')).toEqual(['2026-11-15']);
    expect(payDatesIn('2025-08-15', 12, '2026-10-01', '2026-12-31')).toEqual([]);
  });
  test('a pay date on the edge of the period counts, the day after does not', () => {
    expect(payDatesIn('2026-09-30', 3, '2026-10-01', '2026-12-31')).toEqual(['2026-12-30']);
    expect(payDatesIn('2026-10-01', 3, '2026-10-01', '2026-12-31')).toEqual(['2026-10-01']);
    expect(payDatesIn('2026-12-31', undefined, '2026-10-01', '2026-12-31')).toEqual(['2026-12-31']);
    expect(payDatesIn('2027-01-01', undefined, '2026-10-01', '2026-12-31')).toEqual([]);
    // the 31st clamped to a shorter month stays inside
    expect(payDatesIn('2026-01-31', 1, '2026-02-01', '2026-02-28')).toEqual(['2026-02-28']);
    // beyond two years no step reaches
    expect(payDatesIn('2020-01-15', 1, '2026-01-01', '2026-12-31')).toEqual([]);
  });
  test('the same as the full list for every frequency, pay day and period over three years', () => {
    const periods = ['2025-02-14', '2026-01-31', '2026-11-24', '2027-06-30'].flatMap((d) => { const b = periodBounds(d); return [b.month, b.quarter, b.year]; });
    let checked = 0;
    [undefined, 1, 3, 6, 12].forEach((step) => {
      // every 11th day: each day of the month and of the week comes up, 6,000 checks in all, cheap enough for a loaded machine
      for (let day = 0; day < 3 * 365; day += 11) {
        const payDate = new Date(Date.UTC(2024, 5, 1 + day)).toISOString().slice(0, 10);
        periods.forEach(([from, to]) => { expect(payDatesIn(payDate, step, from, to)).toEqual(allPayDates(payDate, step, from, to)); checked += 1; });
      }
    });
    expect(checked).toBeGreaterThan(5000);
  });
  test('incomeIn adds the same amounts in the same order as before', () => {
    const freq = [undefined, ...Object.keys(STEPS)];
    const ps: Position[] = Array.from({ length: 200 }, (_, i) => ({ account: 'A', kind: 'position', symbol: `S${i}`, description: '', dividendAmount: 0.01 * (i % 37) + 0.137, quantity: 1.3 + i / 7, payDate: new Date(Date.UTC(2025, 0, 1 + i * 4)).toISOString().slice(0, 10), paymentFrequency: freq[i % freq.length], fields: {} }));
    const before = (from: string, to: string, today: string) => {
      let paid = 0;
      let coming = 0;
      ps.forEach((p) => allPayDates(p.payDate!, STEPS[p.paymentFrequency ?? ''], from, to).forEach((d) => { if (d <= today) paid += p.dividendAmount! * p.quantity!; else coming += p.dividendAmount! * p.quantity!; }));
      const r = (x: number) => Math.round(x * 100) / 100;
      return { paid: r(paid), coming: r(coming), total: r(paid + coming) };
    };
    ['2026-02-14', '2026-11-24', '2027-01-01'].forEach((today) => {
      const b = periodBounds(today);
      [b.month, b.quarter, b.year].forEach(([from, to]) => expect(incomeIn(ps, from, to, today)).toEqual(before(from, to, today)));
    });
  });
});

test('a dividend row says the yield a year and the payments a year after its ticker', () => {
  expect(yieldNote({ distRate: 5.587, paymentFrequency: 'Quarterly' })).toBe('5.59% / 4');
  // no rate from Fidelity: 0.25 a share, 12 times a year, at 50 -> 6%
  expect(yieldNote({ dividendAmount: 0.25, lastPrice: 50, paymentFrequency: 'Monthly' })).toBe('6.00% / 12');
  expect(yieldNote({ distRate: 3, dividendAmount: 0.25, lastPrice: 50, paymentFrequency: 'Monthly' })).toBe('3.00% / 12');
  // a part that is not known is left out
  expect(yieldNote({ distRate: 2.5 })).toBe('2.50%');
  expect(yieldNote({ paymentFrequency: 'Semi-annually' })).toBe('2');
  expect(yieldNote({ dividendAmount: 0.25, lastPrice: 0, paymentFrequency: 'Annually' })).toBe('1');
  expect(yieldNote({})).toBe('');
});

test('upcoming dividends are ordered by several choices: the next one orders what the first left equal', () => {
  const row = (symbol: string, payout: number | undefined, distRate: number | undefined, paymentFrequency: string, exDate: string, payDate: string) =>
    ({ account: 'T1', kind: 'position' as const, symbol, description: '', fields: {}, shares: 1, payout, distRate, paymentFrequency, exDate, payDate });
  const rows = [
    row('AAA', 1.17, 5.59, 'Quarterly', '2026-11-27', '2026-12-11'),
    row('BBB', 0.72, 6.63, 'Monthly', '2026-11-27', '2026-11-30'),
    row('CCC', 0.72, 11.9, 'Monthly', '2026-11-30', '2026-11-26'), // its pay date is today
    row('DDD', undefined, undefined, '', '2026-12-01', '2026-12-05'),
  ];
  const order = (...sorts: Parameters<typeof sortDividends>[1]) => sortDividends(rows, sorts, '2026-11-26').map((r) => r.symbol).join(' ');
  // dollars: the biggest first, equal ones by the ticker, a row with no payout last
  expect(order('payout')).toBe('AAA BBB CCC DDD');
  expect(order('yield')).toBe('CCC BBB AAA DDD');
  // the more frequent first, then by dollars or by the yield
  expect(order('frequency', 'payout')).toBe('BBB CCC AAA DDD');
  expect(order('frequency', 'yield')).toBe('CCC BBB AAA DDD');
  // the owner's example: monthly first, among them the nearest ex date, the same day by the bigger yield
  expect(order('frequency', 'exDate', 'yield')).toBe('BBB CCC AAA DDD');
  // the nearest ex date first, the same day by dollars or by the yield
  expect(order('exDate', 'payout')).toBe('AAA BBB CCC DDD');
  expect(order('exDate', 'yield')).toBe('BBB AAA CCC DDD');
  // a pay date of today is no longer ahead: it goes last
  expect(order('payDate')).toBe('BBB DDD AAA CCC');
  expect(rows.map((r) => r.symbol).join(' ')).toBe('AAA BBB CCC DDD'); // the list given is not touched
});

test('a sort pill: the order of the clicks is the priority, dollars and percent take each other\'s place', () => {
  // a pill clicked later comes later, whatever it is
  expect(toggleDivSort(['payout'], 'frequency')).toEqual(['payout', 'frequency']);
  expect(toggleDivSort(['frequency', 'payout'], 'exDate')).toEqual(['frequency', 'payout', 'exDate']);
  expect(toggleDivSort(['exDate', 'frequency'], 'yield')).toEqual(['exDate', 'frequency', 'yield']);
  // never both sizes: the new one takes the place of the other and keeps its priority
  expect(toggleDivSort(['payout'], 'yield')).toEqual(['yield']);
  expect(toggleDivSort(['payout', 'frequency', 'exDate'], 'yield')).toEqual(['yield', 'frequency', 'exDate']);
  expect(toggleDivSort(['frequency', 'exDate', 'payout'], 'yield')).toEqual(['frequency', 'exDate', 'yield']);
  // a chosen one is taken out, the last one too: no other pill is chosen in its place
  expect(toggleDivSort(['exDate', 'payout'], 'exDate')).toEqual(['payout']);
  // the last one switched off: not the other size in its place, the ex date (the order the list has anyway)
  expect(toggleDivSort(['payout'], 'payout')).toEqual(['exDate']);
  expect(toggleDivSort(['yield'], 'yield')).toEqual(['exDate']);
  expect(toggleDivSort(['frequency'], 'frequency')).toEqual(['exDate']);
  expect(toggleDivSort(['exDate'], 'exDate')).toEqual(['exDate']);
  expect(toggleDivSort([], 'yield')).toEqual(['yield']);
  // a saved list is cleaned: unknown and repeated keys go, of two sizes the first stays, the order is kept
  expect(asDivSorts(['yield', 'nope', 'yield', 'exDate'])).toEqual(['yield', 'exDate']);
  expect(asDivSorts(['payout', 'frequency', 'yield'])).toEqual(['payout', 'frequency']);
  expect(asDivSorts(undefined)).toEqual(['payout']);
  expect(asDivSorts([])).toEqual(['exDate']);
  expect(asDivSorts(['nope'])).toEqual(['exDate']);
});

test('the owner\'s card of 2026-11-28: by yield alone, then with the frequency chosen too', () => {
  const row = (symbol: string, distRate: number, paymentFrequency: string) => ({ account: 'T1', kind: 'position' as const, symbol, description: '', fields: {}, shares: 1, payout: 1, distRate, paymentFrequency, exDate: '2026-11-30', payDate: '2026-12-15' });
  const rows = [row('O', 5.4, 'Monthly'), row('ADC', 4.35, 'Monthly'), row('QSIX', 3.62, 'Monthly'), row('FDS', 1.43, 'Quarterly'), row('CBOE', 0.98, 'Quarterly'), row('TFPM', 0.83, 'Quarterly'), row('CDE', 0.34, 'Semi-annually'), row('KNSL', 0.24, 'Quarterly')];
  const order = (sorts: Parameters<typeof sortDividends>[1]) => sortDividends(rows, sorts, '2026-11-28').map((r) => r.symbol).join(' ');
  expect(order(['yield'])).toBe('O ADC QSIX FDS CBOE TFPM CDE KNSL');
  expect(order([])).toBe(rows.map((r) => r.symbol).join(' ')); // nothing chosen: not sorted, as the rows came
  expect(sortDividends(rows, [], '2026-11-28')).not.toBe(rows); // still a copy
  // the frequency clicked after the yield orders only rows of the same yield: CDE (0.34%) stays above KNSL (0.24%)
  expect(order(toggleDivSort(['yield'], 'frequency'))).toBe('O ADC QSIX FDS CBOE TFPM CDE KNSL');
  // the frequency clicked first, the yield second: monthly, quarterly, then the one that pays twice a year
  expect(order(toggleDivSort(['frequency'], 'yield'))).toBe('O ADC QSIX FDS CBOE TFPM KNSL CDE');
});

test('an ex date of today is not upcoming any more: the dividend can no longer be bought', () => {
  const p = (symbol: string, exDate: string) => ({ account: 'T1', kind: 'position' as const, symbol, description: '', quantity: 1, dividendAmount: 1, exDate, fields: {} });
  expect(upcomingDividends([p('TODAY', '2026-11-27'), p('NEXT', '2026-11-28'), p('PAST', '2026-11-20')], '2026-11-27').map((r) => r.symbol)).toEqual(['NEXT']);
});

test('a rate of several positions is weighed by their value, a position without the rate counting as zero', () => {
  const p = (currentValue: number, distRate?: number, secYield?: number, kind: Position['kind'] = 'position'): Position => ({ account: 'A', kind, symbol: 'X', description: '', currentValue, distRate, secYield, fields: {} });
  const ps = [p(100, 4), p(300, 2, 1), p(600), p(5000, 9, 9, 'core')];
  // (4 x 100 + 2 x 300 + 0 x 600) / 1000: the one that pays nothing counts as 0, the cash is left out
  expect(weightedRate(ps, (x) => x.distRate)).toBe(1);
  // (1 x 300 + 0 x 100 + 0 x 600) / 1000
  expect(weightedRate(ps, (x) => x.secYield)).toBe(0.3);
  // every one "--": zero, not nothing
  expect(weightedRate([p(600), p(400)], (x) => x.distRate)).toBe(0);
  // by hand: 50% of the money at 3%, 50% at 1% -> 2%
  expect(weightedRate([p(500, 3), p(500, 1)], (x) => x.distRate)).toBe(2);
  expect(weightedRate([], (x) => x.distRate)).toBeUndefined();
  expect(weightedRate([p(5000, 9, 9, 'core')], (x) => x.distRate)).toBeUndefined(); // only cash: no security to weigh
});

test('the dividends order chips: one Dividends chip, its unit $ or % chosen apart', () => {
  expect(divChips(['frequency', 'yield'])).toEqual(['frequency', 'size']);
  expect(divSizeOf(['frequency', 'yield'], 'payout')).toBe('yield');
  expect(divSizeOf(['frequency'], 'yield')).toBe('yield');
  // Dividends on: the size in the kept unit, after the chosen ones; off: taken out
  expect(toggleDivChip(['frequency'], 'size', 'yield')).toEqual(['frequency', 'yield']);
  expect(toggleDivChip(['frequency', 'payout'], 'size', 'yield')).toEqual(['frequency']);
  expect(toggleDivChip(['payout'], 'exDate', 'payout')).toEqual(['payout', 'exDate']);
  // the unit changes in its place; with no size in the order nothing moves
  expect(setDivSize(['payout', 'exDate'], 'yield')).toEqual(['yield', 'exDate']);
  expect(setDivSize(['exDate'], 'yield')).toEqual(['exDate']);
  expect([asDivSize('yield'), asDivSize('x')]).toEqual(['yield', 'payout']);
});
