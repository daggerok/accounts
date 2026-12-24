/// <reference types="bun" />
/// <reference lib="esnext" />
// X-ray of the allocation cards on a made-up book: the lines add up to the total, a stock has the share of Defunds
import { expect, test } from 'bun:test';
import type { Dataset } from '../../shared/model';
import { AAAA, CASH, FUNDS, HC, IT, POSITIONS, book, cash, demo, etf, fund, look, pos, sec } from '../../test/xray-book';
import type { LookState } from './look-through-feed';
import { stocksSector } from './sector-names';
import { lookOf, xrayCsv, xrayFile, xrayMembers, xrayMembersCsv, xrayOf, xrayRows, xraySlices, type Xray } from './xray';

const round = (n: number): number => Math.round(n * 1e6) / 1e6;
const view = (ds: Dataset, state: LookState | null): Xray => xrayOf(ds, [demo], state);
const main = () => view(book(...POSITIONS), look());
const table = (x: Xray, cut: 'sector' | 'type') => xrayRows(x, cut).map((r) => [r.name, round(r.value), round(r.direct), round(r.through), round(r.pct)]);
const values = (x: Xray, cut: 'sector' | 'type') => Object.fromEntries(xrayRows(x, cut).map((r) => [r.name, round(r.value)]));
const sums = (x: Xray, cut: 'sector' | 'type') => xrayRows(x, cut).reduce((s, r) => [s[0]! + r.value, s[1]! + r.pct], [0, 0]).map(round);

test('the sector cut: every expanded fund is replaced by what it holds, the rest stays named lines', () => {
  const x = main();
  expect(table(x, 'sector')).toEqual([
    [IT, 2400, 1000, 1400, 48], [HC, 800, 0, 800, 16], ['Cash', 500, 500, 0, 10], ['Funds not expanded', 500, 500, 0, 10],
    ['Rest of expanded funds', 450, 0, 450, 9], ['Other', 350, 0, 350, 7],
  ]);
  expect(sums(x, 'sector')).toEqual([5000, 100]);
  expect(xraySlices(x, 'sector')[0]).toEqual({ name: IT, value: 2400, pct: 48 });
  expect([x.funds, x.expanded, round(x.left), x.atLeast, x.failed, x.noSectors, x.skipped]).toEqual([3, 2, 950, true, false, false, 0]);
});

test('the security type cut', () => {
  const x = main();
  expect(table(x, 'type').map((r) => [r[0], r[1], r[4]])).toEqual([['Equity', 3200, 64], ['Cash', 500, 10], ['Funds not expanded', 500, 10], ['Rest of expanded funds', 450, 9], ['Other', 350, 7]]);
  expect(sums(x, 'type')).toEqual([5000, 100]);
});

test('the securities of a category, each with the share Defunds gives it', () => {
  const x = main();
  const it = xrayMembers(x, 'sector', IT);
  expect(it.map((m) => [m.label, m.value, m.pct, m.ofAll, m.via.map((v) => [v.fund, v.value])])).toEqual([['AAAA', 2400, 100, 48, [['FNDA', 1000], ['FNDB', 400]]]]);
  const all = xrayRows(x, 'sector').reduce<ReturnType<typeof xrayMembers>>((a, r) => a.concat(xrayMembers(x, 'sector', r.name)), []);
  const { companies } = lookOf(book(...POSITIONS), [demo], look());
  expect(companies.length).toBe(3);
  companies.forEach((c) => expect(all.find((m) => m.key === c.key)!.ofAll).toBeCloseTo(c.pct, 9));
  expect(xrayMembers(x, 'sector', 'Rest of expanded funds').map((m) => [m.label, round(m.value)])).toEqual([['FNDB', 250], ['FNDA', 200]]);
});

test('one sector is one slice: the names of the Stocks app become Fidelity\'s', () => {
  expect(IT).toBe('Information technology');
  const names = ['Healthcare', 'Basic Materials', 'Financial Services', 'Consumer Defensive', 'Industrials', 'Technology', 'Consumer Cyclical', 'Communication Services', 'Real Estate', 'Energy', 'Utilities'].map(stocksSector);
  expect(new Set(names.filter(Boolean)).size).toBe(11);
  expect(lookOf(book(...POSITIONS), [demo], look()).companies.map((c) => c.sector)).toEqual([IT, HC, '']);
});

test('a fund held directly and inside another fund is one line of Funds not expanded', () => {
  const x = view(book(etf('FNDA', 1000), etf('FNDZ', 200)), look([fund('FNDA', 'ok', sec('BETA DEMO', 'BBBB', '222222101', 60), sec('ZETA FUND', 'FNDZ', '222222200', 30)), fund('FNDZ', 'no-brand')], { fundTickers: ['FNDZ'] }));
  expect(xrayMembers(x, 'sector', 'Funds not expanded').map((m) => [m.label, m.direct, m.through, m.value])).toEqual([['FNDZ', 200, 300, 500]]);
  expect(xrayMembers(x, 'type', 'Funds not expanded').length).toBe(1);
  expect(values(x, 'sector')).toEqual({ [HC]: 600, 'Funds not expanded': 500, 'Rest of expanded funds': 100 });
  expect(x.total).toBe(1200);
});

test('a bond inside a fund is Bonds in both cuts', () => {
  const x = view(book(etf('FNDA', 1000)), look([fund('FNDA', 'ok', sec('DEMO BOND', '', '', 40, { Coupon: '4.5' }), sec('ALPHA DEMO INC', 'AAAA', '111111118', 50), cash(10))]));
  expect(values(x, 'sector')).toEqual({ [IT]: 500, Bonds: 400, 'Rest of expanded funds': 100 });
  expect(values(x, 'type')).toEqual({ Equity: 500, Bonds: 400, 'Rest of expanded funds': 100 });
});

test('a foreign share is Equity without a sector; a bond held directly keeps its category', () => {
  const x = view(book(etf('FNDA', 1000), pos('DEMOBOND', 100, { securityType: 'Corporate Bond' })), look([fund('FNDA', 'ok', sec('ROCHA', 'AAAA NA', 'N11111114', 100, { 'Asset Class': 'Equity' }))]));
  expect(values(x, 'sector')).toEqual({ Other: 1100 });
  expect(values(x, 'type')).toEqual({ Equity: 1000, 'Corporate Bond': 100 });
});

test('two companies of one name without tickers get two labels', () => {
  const x = view(book(etf('FNDA', 1000)), look([fund('FNDA', 'ok', sec('OMEGA', '', 'N11111114', 10), sec('OMEGA', '', 'H22222220', 5))]));
  expect(xrayMembers(x, 'sector', 'Other').map((m) => [m.label, round(m.value)])).toEqual([['OMEGA', 100], ['OMEGA (2)', 50]]);
});

test('a position with a negative value is in no line and said apart', () => {
  const x = view(book(...POSITIONS, pos('DDDD', -50, { securityType: 'Equity' })), look());
  expect([x.total, x.skipped]).toEqual([5000, -50]);
  expect(sums(x, 'sector')).toEqual([5000, 100]);
});

test('nothing could be read, no funds, no sectors', () => {
  const failed = view(book(...POSITIONS), look([fund('FNDA', 'failed'), fund('FNDB', 'failed'), fund('FNDC', 'failed')]));
  expect(failed.failed).toBe(true);
  expect(values(failed, 'sector')).toEqual({ 'Funds not expanded': 3500, [IT]: 1000, Cash: 500 });
  const none = view(book(AAAA, CASH), null);
  expect([none.funds, none.failed, none.noSectors, values(none, 'sector')]).toEqual([0, false, false, { [IT]: 1000, Cash: 500 }]);
  expect(view(book(...POSITIONS), look(FUNDS, { sectors: {} })).noSectors).toBe(true);
});

test('a fund whose published weights are over 100% keeps a negative rest, the sum holds', () => {
  const x = view(book(etf('FNDA', 1000)), look([fund('FNDA', 'ok', sec('ALPHA DEMO INC', 'AAAA', '111111118', 110))]));
  expect(values(x, 'sector')).toEqual({ [IT]: 1100, 'Rest of expanded funds': -100 });
  expect(sums(x, 'sector')).toEqual([1000, 100]);
});

test('the calculation is shared: the same dataset, accounts and holdings give the same object', () => {
  const ds = book(...POSITIONS);
  const state = look();
  const a = lookOf(ds, [demo], state);
  const x = xrayOf(ds, [demo], state);
  expect(lookOf(ds, [{ ...demo }], state)).toBe(a);
  expect(xrayOf(ds, [{ ...demo }], state)).toBe(x);
  expect(lookOf(ds, [demo], look())).not.toBe(a);
});

test('the CSV files', () => {
  const x = main();
  expect(xrayCsv(xrayRows(x, 'sector')).split('\n').slice(0, 2)).toEqual(['Name,Value,Direct,Through funds,Allocation %', `${IT},2400,1000,1400,48`]);
  expect(xrayMembersCsv(xrayMembers(x, 'sector', IT)).split('\n')[1]).toBe('AAAA,ALPHA DEMO INC,2400,1000,1400,100,48,FNDA FNDB');
  expect([xrayFile('sector', '2026-12-24', 'Cash'), xrayFile('type', '2026-12-24')]).toEqual(['accounts-categories-xray-sector-cash-2026-12-24.csv', 'accounts-categories-xray-type-2026-12-24.csv']);
});
