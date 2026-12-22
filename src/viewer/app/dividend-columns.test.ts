/// <reference types="bun" />
/// <reference lib="esnext" />
// Made-up numbers (ticker DEMO, account A)
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import type { Txn } from '../../shared/transactions';
import { adjustedCost, dividendGrowth, fdYield, forwardDividend, yieldOnCost, yieldOnCostTotal } from './dividend-columns';
import { dpsFromJson, dpsToJson, loadDps, parseDps, withDps } from './dps-feed';
import { positionColumn } from './position-columns';
import { trIndex, withTr } from './total-return';

const pos = (extra: Partial<Position>): Position => ({ account: 'A', kind: 'position', symbol: 'DEMO', description: '', fields: {}, ...extra });
const pays = pos({ dividendAmount: 0.5, paymentFrequency: 'Quarterly', lastPrice: 40, costBasisPerShare: 25, quantity: 10, costBasisTotal: 250 });

test('forward dividend: 0.50 a quarter is 2 a year: 5% of a price of 40, 8% of a cost of 25', () => {
  expect(forwardDividend(pays)).toBe(2);
  expect(fdYield(pays)).toBe(5);
  expect(yieldOnCost(pays)).toBe(8);
  expect(forwardDividend(pos({ dividendAmount: 0.1, paymentFrequency: 'Weekly' }))).toBeCloseTo(5.2, 9);
});

test('a payment, a frequency, a price or a cost that is not known gives no yield; a column then sorts as 0 and shows --', () => {
  expect(fdYield({ ...pays, dividendAmount: undefined })).toBeUndefined();
  expect(fdYield({ ...pays, paymentFrequency: 'Irregular' })).toBeUndefined();
  expect(fdYield({ ...pays, lastPrice: 0 })).toBeUndefined();
  expect(yieldOnCost({ ...pays, costBasisPerShare: undefined })).toBeUndefined();
  const col = positionColumn('fdYield')!;
  expect([col.text(pays), col.text(pos({})), col.value!(pos({}))]).toEqual(['5.00%', '--', 0]);
});

test('yield on cost of several: dollars over dollars, not an average; a payer of nothing counts, an unknown cost does not', () => {
  // 20 a year on 250 and nothing on 750: 2%
  expect(yieldOnCostTotal([pays, pos({ quantity: 10, costBasisPerShare: 75 }), pos({ quantity: 10, dividendAmount: 9, paymentFrequency: 'Annually' })])).toBe(2);
  expect(yieldOnCostTotal([])).toBeUndefined();
});

const today = '2026-12-14';
const tx = (p: Partial<Txn>): Txn => ({ account: 'A', date: '', mnemonic: '', cat: '', sub: '', dir: '', symbol: 'DEMO', qty: 0, net: 0, desc: '', cancelled: false, ...p });
const buy = tx({ date: '2025-01-10', cat: 'TR', sub: 'BY', mnemonic: 'BOT', qty: 10, net: -1000 });
const div = (date: string, net: number) => tx({ date, cat: 'DV', sub: 'VP', mnemonic: 'DIV', net });
const cost = (rows: Txn[], p: Partial<Position>) => adjustedCost(withTr([pos({ currentValue: 1200, ...p })], trIndex(rows), () => new Set(['A']), ['All'], today, () => null)[0]!);

test('Adjusted CB: the cost less the dividends of the shares held now', () => {
  expect(cost([buy, div('2025-06-10', 30), div('2026-06-10', 45.5)], { quantity: 10, costBasisTotal: 1000 })).toBe(924.5);
  expect(cost([buy], { quantity: 10, costBasisTotal: 1000 })).toBe(1000);
  // 30 reinvested into 0.3 shares: the cost is 1030, the money put in from outside 1000
  expect(cost([buy, div('2025-06-10', 30), tx({ date: '2025-06-10', cat: 'DV', sub: 'RN', mnemonic: 'RIN', qty: 0.3, net: -30 })], { quantity: 10.3, costBasisTotal: 1030 })).toBe(1000);
  // a fee is no dividend; a dividend of an earlier holding, sold out since, is not of these shares
  expect(cost([buy, div('2025-06-10', 30), tx({ date: '2025-07-01', cat: 'FE', sub: 'AF', mnemonic: 'FEE', net: -5 })], { quantity: 10, costBasisTotal: 1000 })).toBe(970);
  const before = [tx({ date: '2024-01-10', cat: 'TR', sub: 'BY', mnemonic: 'BOT', qty: 5, net: -400 }), div('2024-03-10', 99), tx({ date: '2024-05-10', cat: 'TR', sub: 'SL', mnemonic: 'SLD', qty: -5, net: 450 })];
  expect(cost([...before, buy, div('2025-06-10', 30)], { quantity: 10, costBasisTotal: 1000 })).toBe(970);
  // paid back more than it cost
  expect(cost([buy, div('2025-06-10', 1100)], { quantity: 10, costBasisTotal: 1000 })).toBe(-100);
});

test('Adjusted CB stays empty when the history does not reach the first buy, there is no cost, or a part of a merged line has none', () => {
  expect(cost([buy, div('2025-06-10', 30)], { quantity: 14, costBasisTotal: 1400 })).toBeUndefined();
  expect(cost([div('2025-06-10', 30)], { quantity: 10, costBasisTotal: 1000 })).toBeUndefined();
  expect(cost([buy], { quantity: 10 })).toBeUndefined();
  const merged = { quantity: 10, costBasisTotal: 600, costBasisPerShare: 100, accounts: ['A', 'B'] } as Partial<Position>;
  expect(cost([buy], merged)).toBeUndefined();
  expect(cost([buy], { ...merged, costBasisTotal: 1000 })).toBe(1000);
});

const dps = (asOf: string, ...years: Array<[number, number]>) => ({ asOf, years });
test('AVG and Min DGR 5Y: growths of 10, 20, 0, -50 and 100% of 2021 to 2025: a mean of 16%, the lowest -50% in 2024; 2026 is not over', () => {
  const g = dividendGrowth(dps('2026-12-14', [2026, 0.1], [2025, 1.32], [2024, 0.66], [2023, 1.32], [2022, 1.32], [2021, 1.1], [2020, 1], [2019, 0.9]))!;
  expect(g.avg).toBeCloseTo(16, 9);
  expect(g.min).toBeCloseTo(-50, 9);
  expect(g).toMatchObject({ minYear: 2024, from: 2021, to: 2025 });
});
test('DGR is empty without 7 years of payments in a row, without data, and never reads a first part year as growth', () => {
  const six: Array<[number, number]> = [[2025, 1], [2024, 1], [2023, 1], [2022, 1], [2021, 1], [2020, 0.25]];
  expect(dividendGrowth(dps('2026-12-14', ...six))).toBeNull();
  expect(dividendGrowth(dps('2026-12-14', ...six.filter((y) => y[0] !== 2023), [2019, 1]))).toBeNull();
  expect(dividendGrowth(undefined)).toBeNull();
  expect(dividendGrowth(dps('', [2025, 1]))).toBeNull();
});

const file = { market: { asOfDate: '2026-12-14', annualDps: [{ year: 2025, dps: 1 }, { year: 2024, dps: 'x' }, null, { year: 2026, dps: 0.5 }] } };
test('the feed: a company file cut to its years; another shape is none; the cache reads back', () => {
  expect(parseDps(file)).toEqual({ asOf: '2026-12-14', years: [[2026, 0.5], [2025, 1]] });
  expect([parseDps(null), parseDps({ market: {} }), parseDps({ market: { annualDps: [] } })]).toEqual([null, null, null]);
  const s = { loadedAt: 5, asked: ['DEMO'], entries: { DEMO: parseDps(file)! } };
  expect(dpsFromJson(dpsToJson(s))).toEqual(s);
  expect([dpsFromJson(null), dpsFromJson('{"v":9}'), dpsFromJson('nope')]).toEqual([null, null, null]);
});

test('the feed: one file a stock, once a day; a stock bought since alone; offline keeps what was read', async () => {
  const asked: string[] = [];
  const fetcher = async (url: RequestInfo | URL) => { asked.push(String(url)); return String(url).indexOf('/DEMO/') > 0 ? new Response(JSON.stringify(file)) : new Response('', { status: 404 }); };
  const one = await loadDps(['DEMO', 'DEMOX'], fetcher, 1000, null);
  expect(one).toMatchObject({ loadedAt: 1000, asked: ['DEMO', 'DEMOX'] });
  expect(Object.keys(one.entries)).toEqual(['DEMO']);
  expect(asked[0]).toBe('https://daggerok.github.io/Stocks/api/stocks/companies/DEMO/meta.json');
  asked.length = 0;
  expect(await loadDps(['DEMO', 'DEMOX'], fetcher, 2000, one)).toBe(one);
  const two = await loadDps(['DEMO', 'DEMOX', 'DEMOY'], fetcher, 2000, one);
  expect(asked.length > 0 && asked.every((u) => /DEMO[.-]?Y/.test(u))).toBe(true);
  expect(two).toMatchObject({ loadedAt: 1000, asked: ['DEMO', 'DEMOX', 'DEMOY'], entries: one.entries });
  const off = await loadDps(['DEMO'], async () => { throw new Error('offline'); }, 1000 + 86_400_000, one);
  expect(off.entries).toEqual(one.entries);
  expect(off.loadedAt).toBeLessThan(1000 + 86_400_000);
  const p = [pos({}), pos({ symbol: 'DEMOX' })];
  expect(withDps(p, null)).toBe(p);
  expect(withDps(p, one).map((x) => x.dps)).toEqual([one.entries.DEMO!, undefined]);
});
