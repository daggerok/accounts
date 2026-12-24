/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import type { Txn } from '../../shared/transactions';
import { changePct, comparisons, futureByMonth, growthBySymbol, holdings, incomeShares, isDividend, monthSeries, paidByMonth, paidBySymbol, paidTotal, periodStart, rankBy, yieldFigures } from './div-analytics';
import { yieldOnCostTotal } from './dividend-columns';

const pos = (symbol: string, extra: Partial<Position>): Position => ({ account: 'X00001111', kind: 'position', symbol, description: `Demo ${symbol}`, fields: {}, ...extra });
const ps: Position[] = [
  pos('AAAA', { currentValue: 1000, costBasisTotal: 500, estAnnualIncome: 50 }),
  pos('AAAA', { account: 'X00002222', currentValue: 1000, costBasisTotal: 1500, estAnnualIncome: 30 }),
  pos('BBBB', { currentValue: 2000, costBasisTotal: 2000, estAnnualIncome: 20 }),
  pos('CCCC', { currentValue: 1000, estAnnualIncome: 0 }),
  { ...pos('CORE', { currentValue: 500 }), kind: 'core' },
];
const tx = (p: Partial<Txn>): Txn => ({ account: 'X00001111', date: '2026-01-10', mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'AAAA', qty: 0, net: 10, desc: 'DIVIDEND RECEIVED', cancelled: false, ...p });
const numbers = new Set(['X00001111']);

test('yield and yield on cost: income over value of the securities, over the cost of the ones with a cost; cash is not a security', () => {
  expect(yieldFigures(ps)).toEqual({ income: 100, yield: 2, onCost: 2.5 });
  expect(yieldFigures([])).toEqual({ income: 0, yield: null, onCost: null });
});

test('yield on cost counts the cost of a security that pays nothing, as the YoC total of Positions does', () => {
  const paying = pos('AAAA', { currentValue: 1000, costBasisTotal: 1000, costBasisPerShare: 100, quantity: 10, estAnnualIncome: 40, dividendAmount: 1, paymentFrequency: 'Quarterly' });
  const silent = pos('BBBB', { currentValue: 1000, costBasisTotal: 1000, costBasisPerShare: 100, quantity: 10 });
  expect(yieldFigures([paying, silent])).toEqual({ income: 40, yield: 2, onCost: 2 });
  expect(yieldFigures([paying, silent]).onCost).toBe(yieldOnCostTotal([paying, silent])!);
  expect(yieldFigures([paying]).onCost).toBe(yieldOnCostTotal([paying])!);
});

test('holdings: one row a symbol across accounts, only the payers, the largest income first', () => {
  const hs = holdings(ps);
  expect(hs.map((h) => [h.symbol, h.value, h.income, h.yield, h.onCost])).toEqual([['AAAA', 2000, 80, 4, 4], ['BBBB', 2000, 20, 1, 1]]);
});

test('rankBy: by the chosen metric, largest first', () => {
  const hs = holdings(ps);
  expect(rankBy(hs, 'income').map((h) => h.symbol)).toEqual(['AAAA', 'BBBB']);
  expect(rankBy(hs, 'yield').map((h) => h.of)).toEqual([4, 1]);
});

test('income shares add up to 100', () => {
  const s = incomeShares(holdings(ps));
  expect(s.map((x) => [x.name, x.value, x.pct])).toEqual([['AAAA', 80, 80], ['BBBB', 20, 20]]);
});

test('paid: interest, cancelled and other accounts are not dividends; by month, by symbol, total', () => {
  const rows = [
    tx({ date: '2026-01-10', net: 10 }), tx({ date: '2026-01-20', net: 5, symbol: 'BBBB' }), tx({ date: '2026-03-02', net: 7 }),
    tx({ date: '2026-02-01', net: 99, mnemonic: 'INT', desc: 'INTEREST EARNED' }), tx({ date: '2026-02-02', net: 99, cancelled: true }), tx({ date: '2026-02-03', net: 99, account: 'X00009999' }),
  ];
  expect(isDividend(rows[3]!)).toBe(false);
  expect(Array.from(paidByMonth(rows, numbers, '2026-01-01', '2026-12-31'))).toEqual([['2026-01', 15], ['2026-03', 7]]);
  expect(monthSeries(paidByMonth(rows, numbers, '2026-01-01', '2026-12-31'), '2026-01-01', '2026-04-15')).toEqual([{ month: '2026-01', usd: 15 }, { month: '2026-02', usd: 0 }, { month: '2026-03', usd: 7 }, { month: '2026-04', usd: 0 }]);
  expect(paidBySymbol(rows, numbers, '2026-01-01', '2026-12-31').map((x) => [x.symbol, x.usd, Math.round(x.pct)])).toEqual([['AAAA', 17, 77], ['BBBB', 5, 23]]);
  expect(paidTotal(rows, numbers, '2026-01-01', '2026-02-28')).toBe(15);
});

test('change: percent against what was before; none when nothing was before', () => {
  expect(changePct(150, 100)).toBe(50);
  expect(changePct(50, 100)).toBe(-50);
  expect(changePct(5, 0)).toBeNull();
});

test('comparisons: the year and the month so far against the same span before; null when the history does not reach back', () => {
  const rows = [tx({ date: '2025-02-10', net: 10 }), tx({ date: '2025-12-05', net: 4 }), tx({ date: '2026-02-10', net: 15 }), tx({ date: '2026-12-03', net: 6 })];
  const c = comparisons(rows, numbers, '2026-12-21', '2025-01-01');
  expect(c.year).toEqual({ usd: 21, before: 14, change: 50 });
  expect(c.month).toEqual({ usd: 6, before: 0, change: null });
  expect(comparisons(rows, numbers, '2026-12-21', '2025-06-01').year.change).toBeNull();
  expect(comparisons(rows, numbers, '2026-12-21', null).year.change).toBeNull();
});

test('period start: this year, the last 12 months, the whole history', () => {
  expect(periodStart('ytd', '2026-12-21', '2024-05-05')).toBe('2026-01-01');
  expect(periodStart('1y', '2026-12-21', '2024-05-05')).toBe('2025-12-22');
  expect(periodStart('all', '2026-12-21', '2024-05-05')).toBe('2024-05-05');
  expect(periodStart('all', '2026-12-21', null)).toBe('2026-12-21');
});

test('growth: first and last whole year with payments; a part year and this year do not count; one year is no growth', () => {
  const rows = [
    tx({ date: '2023-06-01', net: 100 }), tx({ date: '2025-06-01', net: 121 }), tx({ date: '2026-03-01', net: 999 }),
    tx({ date: '2024-06-01', net: 10, symbol: 'BBBB' }),
    tx({ date: '2022-12-01', net: 500, symbol: 'DDDD' }), tx({ date: '2024-12-01', net: 800, symbol: 'DDDD' }),
  ];
  // the history starts in mid-2022: 2022 is a part year
  expect(growthBySymbol(rows, numbers, '2026-12-21', '2022-06-01')).toEqual([{ symbol: 'AAAA', growth: 10, from: 2023, to: 2025 }]);
  expect(growthBySymbol(rows, numbers, '2026-12-21', null)).toEqual([]);
});

test('future payments: the next 12 months by month, the dividend per payment times the shares, the estimate when there is no amount', () => {
  const q = [
    pos('AAAA', { quantity: 10, dividendAmount: 1, payDate: '2026-12-30', paymentFrequency: 'Quarterly' }),
    pos('BBBB', { quantity: 12, estAnnualIncome: 144, payDate: '2027-01-15', paymentFrequency: 'Monthly' }),
    pos('CCCC', { quantity: 5, dividendAmount: 1 }),
  ];
  const f = futureByMonth(q, '2026-12-21');
  expect(f.months.length).toBe(13);
  expect(f.months[0]).toEqual({ month: '2026-12', usd: 10 });
  expect(f.months[1]).toEqual({ month: '2027-01', usd: 12 });
  expect(f.months.find((m) => m.month === '2027-03')!.usd).toBe(22);
  expect(f.total).toBe(f.months.reduce((s, m) => s + m.usd, 0));
});
