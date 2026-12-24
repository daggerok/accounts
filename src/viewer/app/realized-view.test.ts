/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Account } from '../../shared/model';
import { REALIZED_STORE } from '../../shared/fixtures/realized-store';
import type { RealizedStore } from '../../shared/realized';
import { shelterOf } from '../../shared/tax';
import type { TaxSummary, TaxYtd } from '../../shared/tax-summary';
import { realizedFirst, realizedTotals, realizedView } from './realized-view';

// made-up accounts and amounts only (the store is the fixture of shared/fixtures/realized-store.ts)
const a1111: Account = { number: 'X00001111', name: 'Demo', group: 'Investment', type: 'Brokerage', asOf: '2026-12-01T00:00:00Z' };
const a2222: Account = { number: 'X00002222', name: 'Demo ROTH IRA', group: 'Retirement', type: 'ROTH IRA', asOf: '2026-12-01T00:00:00Z' };
const S = REALIZED_STORE;
const ytd = (shortTerm: number | null, longTerm: number | null): TaxYtd => ({ asOf: '2026-12-18', boxes: {}, shortTerm, longTerm });
const T: TaxSummary = { years: { '2026': { X00001111: ytd(5.5, 20), X00002222: ytd(12.25, null) } } };
const clone = (): RealizedStore => JSON.parse(JSON.stringify(S)) as RealizedStore;
const TODAY = '2026-12-18';

test('the demo accounts are taxable and a Roth', () => {
  expect(shelterOf(a1111)).toBeNull();
  expect(shelterOf(a2222)).toBe('free');
});

test('the whole year: one taxable line, one sheltered number, the rows newest sale first', () => {
  const v = realizedView(S, [a1111, a2222], '2026', 'YTD', TODAY, T);
  expect(v.state).toBe('rows');
  expect(v.taxable.lines.length).toBe(1);
  expect(v.taxable.lines[0]).toMatchObject({ shortTerm: 5.5, longTerm: 20, total: 25.5, washShort: 2, washLong: null });
  expect([v.taxable.shortTerm, v.taxable.longTerm, v.taxable.total, v.taxable.wash]).toEqual([5.5, 20, 25.5, 2]);
  expect(v.sheltered.lines.length).toBe(1);
  expect(v.sheltered.lines[0]).toMatchObject({ shelter: 'free', total: 12.25 });
  expect(v.sheltered.total).toBe(12.25);
  expect(v.rows.map((r) => r.symbol)).toEqual(['AAAA', 'CCCC', 'BBBB']);
  const [aaaa, cccc, bbbb] = v.rows;
  expect(aaaa).toMatchObject({ sold: '2026-12-18', quantity: 3, shortTerm: 10.5, longTerm: 20, total: 30.5, lotsState: 'read', key: '2026|X00001111|000000AA1' });
  expect(cccc).toMatchObject({ shortTerm: null, longTerm: null, total: 12.25 });
  expect(cccc!.lots[0]).toMatchObject({ term: null, termOff: false, days: 200 });
  expect(bbbb).toMatchObject({ quantity: 5, shortTerm: -5, longTerm: null, total: -5 });
  expect(aaaa!.lots[0]).toMatchObject({ costPerShare: 40, proceedsPerShare: 50.5, days: 28 });
  expect([v.termOff, v.pending, v.lotsOff]).toEqual([0, 0, 0]);
  // the Roth's swapped terms in the tax summary do not break the check
  expect(v.check).toEqual({ holds: true, ours: { shortTerm: 5.5, longTerm: 20 }, fidelity: { shortTerm: 5.5, longTerm: 20 } });
});

test('the check: a differing summary does not hold; none or only the Roth gives no check', () => {
  const off: TaxSummary = { years: { '2026': { X00001111: ytd(6.5, 20), X00002222: ytd(12.25, null) } } };
  const v = realizedView(S, [a1111, a2222], '2026', 'YTD', TODAY, off);
  expect(v.check?.holds).toBe(false);
  expect(v.check?.fidelity.shortTerm).toBe(6.5);
  expect(realizedView(S, [a1111, a2222], '2026', 'YTD', TODAY).check).toBeNull();
  expect(realizedView(S, [a1111, a2222], '2026', 'YTD', TODAY, { years: { '2026': { X00002222: ytd(12.25, null) } } }).check).toBeNull();
});

test('a week and a month: only the lots sold inside, sums from them', () => {
  const d = realizedView(S, [a1111, a2222], '2026', '1W', TODAY, T);
  expect(d.rows.map((r) => r.symbol)).toEqual(['AAAA', 'CCCC']);
  expect([d.taxable.shortTerm, d.taxable.longTerm, d.taxable.total, d.taxable.wash]).toEqual([10.5, 20, 30.5, 0]);
  expect(d.sheltered.total).toBe(12.25);
  expect(d.check).toBeNull();
  const m = realizedView(S, [a1111, a2222], '2026', 'MTD', '2026-03-15', T);
  expect(m.rows.map((r) => r.symbol)).toEqual(['BBBB']);
  expect([m.taxable.shortTerm, m.taxable.longTerm, m.taxable.total]).toEqual([-5, 0, -5]);
  expect(m.sheltered.lines).toEqual([]);
  expect(m.sheltered.total).toBe(0);
  const mtd = realizedView(S, [a1111, a2222], '2026', 'MTD', TODAY, T);
  expect([mtd.rows.map((r) => r.symbol), mtd.taxable.total, mtd.sheltered.total, mtd.check]).toEqual([['AAAA', 'CCCC'], 30.5, 12.25, null]);
  // nine months from 2026-03-19: the sale of 2026-03-10 is out
  const nine = realizedView(S, [a1111, a2222], '2026', '3Q', TODAY, T);
  expect([nine.from, nine.rows.map((r) => r.symbol), nine.taxable.total]).toEqual(['2026-03-19', ['AAAA', 'CCCC'], 30.5]);
  const none = realizedView(S, [a1111, a2222], '2026', '1W', '2026-12-17', T);
  expect(none.state).toBe('empty');
  expect(none.rows).toEqual([]);
});

test('a year not read, no store', () => {
  expect(realizedView(S, [a1111, a2222], '2025', 'YTD', TODAY).state).toBe('not-read');
  expect(realizedView(null, [a1111, a2222], '2026', 'YTD', TODAY).state).toBe('no-store');
});

test('a term that differs from the dates is flagged on a taxable lot only', () => {
  const s = clone();
  const aaaa = s.years['2026']!.X00001111!.positions[0]!;
  aaaa.lots![0] = { acquired: '2025-12-18', sold: '2026-12-18', quantity: 1, cost: 40, proceeds: 50.5, gain: 10.5, term: 'long' };
  aaaa.shortTerm = null; aaaa.longTerm = 30.5;
  const v = realizedView(s, [a1111, a2222], '2026', 'YTD', TODAY);
  expect(v.rows.find((r) => r.symbol === 'AAAA')!.lots[0]!.termOff).toBe(true);
  expect(v.termOff).toBe(1);
  expect(v.rows.find((r) => r.symbol === 'CCCC')!.lots[0]!.termOff).toBe(false);
});

test('lots that do not add up, and lots not read yet', () => {
  const off = clone();
  off.years['2026']!.X00001111!.positions[1]!.lots![0]!.gain = -4;
  const o = realizedView(off, [a1111, a2222], '2026', 'YTD', TODAY);
  expect(o.rows.find((r) => r.symbol === 'BBBB')!.lotsState).toBe('off');
  expect(o.lotsOff).toBe(1);
  const wait = clone();
  delete wait.years['2026']!.X00001111!.positions[0]!.lots;
  const y = realizedView(wait, [a1111, a2222], '2026', 'YTD', TODAY);
  expect(y.rows.find((r) => r.symbol === 'AAAA')).toMatchObject({ lotsState: 'pending', quantity: null });
  const d = realizedView(wait, [a1111, a2222], '2026', '1W', TODAY);
  expect(d.rows.some((r) => r.symbol === 'AAAA')).toBe(false);
  expect(d.pending).toBe(1);
  const none = clone();
  none.years['2026']!.X00001111!.positions[1]!.noLots = true;
  expect(realizedView(none, [a1111], '2026', 'YTD', TODAY).rows.find((r) => r.symbol === 'BBBB')!.lotsState).toBe('none');
});

test('the set shown decides the lines; the totals follow the rows given', () => {
  const only = realizedView(S, [a2222], '2026', 'YTD', TODAY);
  expect(only.taxable.lines).toEqual([]);
  expect(only.rows.map((r) => r.symbol)).toEqual(['CCCC']);
  const t = realizedTotals(realizedView(S, [a1111, a2222], '2026', 'YTD', TODAY).rows);
  expect(t.taxable).toEqual({ cost: 150, proceeds: 175.5, shortTerm: 5.5, longTerm: 20, total: 25.5, count: 2 });
  expect(t.sheltered).toEqual({ cost: 40, proceeds: 52.25, total: 12.25, count: 1 });
});

test('a period over two years: one line per account, the lots of both; All sums the totals of Fidelity', () => {
  const two = clone();
  two.years['2025'] = { X00001111: { shortTerm: null, longTerm: 7, total: 7, washShort: null, washLong: null, positions: [{
    symbol: 'DDDD', description: 'DDDD DEMO', cusip: '000000DD4', cost: 30, proceeds: 37, shortTerm: null, longTerm: 7, total: 7,
    lots: [{ acquired: '2024-01-02', sold: '2025-12-22', quantity: 1, cost: 30, proceeds: 37, gain: 7, term: 'long' }], lotsPrint: '30|37||7',
  }] } };
  const both = [a1111, a2222];
  expect([realizedFirst(two, both, '2026'), realizedFirst(S, both, '2026'), realizedFirst(S, both, '2025'), realizedFirst(null, both, '2026')]).toEqual(['2025-01-01', '2026-01-01', null, null]);
  const y = realizedView(two, both, '2026', '1Y', TODAY, T);
  expect([y.from, y.rows.map((r) => r.symbol)]).toEqual(['2025-12-19', ['AAAA', 'CCCC', 'BBBB', 'DDDD']]);
  expect(y.taxable.lines.map((l) => [l.shortTerm, l.longTerm, l.total, l.washShort])).toEqual([[5.5, 27, 32.5, null]]);
  const all = realizedView(two, both, '2026', 'All', TODAY, T);
  expect(all.taxable.lines.map((l) => [l.shortTerm, l.longTerm, l.total, l.washShort])).toEqual([[5.5, 27, 32.5, 2]]);
  expect([all.check, all.rows.length, all.sheltered.total]).toEqual([null, 4, 12.25]);
  // an earlier year: its own end, nothing of the years after it
  expect(realizedView(two, both, '2025', 'YTD', TODAY).taxable.total).toBe(7);
  expect(realizedView(two, both, '2025', 'All', TODAY).taxable.total).toBe(7);
  expect(realizedView(two, both, '2025', '1W', TODAY)).toMatchObject({ from: '2025-12-25', to: '2025-12-31', state: 'empty' });
});

test('a position without lots has no sold date: counted in the year, said in a period', () => {
  const s = clone();
  const bbbb = s.years['2026']!.X00001111!.positions[1]!;
  bbbb.noLots = true;
  delete bbbb.lots;
  expect([realizedView(s, [a1111], '2026', '1W', TODAY).undated, realizedView(s, [a1111], '2026', 'YTD', TODAY).undated, realizedView(s, [a1111], '2026', 'All', TODAY).undated]).toEqual([1, 0, 0]);
});
