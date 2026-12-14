/// <reference types="bun" />
/// <reference lib="esnext" />
// Made-up rows only (ticker DEMO, accounts A and B), the worked examples of plan personal-perf-columns section 4 and the
// tests T0 to T17 of its section 11
import { expect, test } from 'bun:test';
import type { Txn } from '../../shared/transactions';
import type { Position } from '../../shared/model';
import { ALL_PERIODS } from '../../shared/history';
import { TR_PERIODS, trBaseDay, trDq, trIndex, trIsMove, trKey, trLedger, trRowKind, trTotal, totalReturn, withTr, type TrCell, type TrPeriod } from './total-return';

const today = '2026-12-14';
const tx = (p: Partial<Txn>): Txn => ({ account: 'A', date: '', mnemonic: '', cat: '', sub: '', dir: '', symbol: 'DEMO', qty: 0, net: 0, desc: '', cancelled: false, ...p });
const buy = (date: string, qty: number, net: number, price?: number): Txn => tx({ date, cat: 'TR', sub: 'BY', mnemonic: 'BOT', qty, net, ...(price !== undefined ? { price } : {}) });
const sell = (date: string, qty: number, net: number): Txn => tx({ date, cat: 'TR', sub: 'SL', mnemonic: 'SLD', qty, net });
const div = (date: string, net: number): Txn => tx({ date, cat: 'DV', sub: 'VP', mnemonic: 'DIV', net });
const rin = (date: string, qty: number, net: number): Txn => tx({ date, cat: 'DV', sub: 'RN', mnemonic: 'RIN', qty, net });
const fee = (date: string, net: number): Txn => tx({ date, cat: 'FE', sub: 'AF', mnemonic: 'FEE', net });
const xin = (date: string, qty: number, account = 'A'): Txn => tx({ account, date, cat: 'ZZ', sub: 'BY', mnemonic: 'TFR', qty });
const xout = (date: string, qty: number, account = 'A'): Txn => tx({ account, date, cat: 'ZZ', sub: 'SL', mnemonic: 'TFR', qty });
const split = (date: string, qty: number): Txn => tx({ date, cat: 'CA', sub: 'SP', mnemonic: 'SPL', qty });
type Closes = Record<string, number>;
const cell = (rows: Txn[], qty: number | undefined, value: number | undefined, period: TrPeriod, closes: Closes = {}, scope: string[] = ['A'], day = today): TrCell =>
  totalReturn({ symbol: 'DEMO', rows: trLedger(rows, new Set(scope), day), qty, value, period, today: day, closeOn: (_s, d) => closes[d] ?? null });
const run = (rows: Txn[], qty: number | undefined, value: number | undefined, period: TrPeriod, closes: Closes = {}): TrCell => cell(rows, qty, value, period, closes);
const T4 = [buy('2026-04-14', 10, -1000, 100), div('2026-09-15', 12)];

test('T0: the 17 periods, Summary\'s own order', () => {
  expect(TR_PERIODS).toEqual(['WTD', '1W', 'MTD', '1M', 'QTD', '1Q', '6MTD', '6M', '9MTD', '3Q', 'YTD', '1Y', '2Y', '3Y', '5Y', '10Y', 'All']);
  const at = TR_PERIODS.map((p) => ALL_PERIODS.indexOf(p));
  expect(at.every((i) => i >= 0)).toBe(true);
  expect(at.slice().sort((a, b) => a - b)).toEqual(at);
});

test('T1: the base days on 2026-12-14', () => {
  expect(TR_PERIODS.map((p) => trBaseDay(p, today))).toEqual(['2026-12-13', '2026-12-07', '2026-11-30', '2026-11-14', '2026-09-30', '2026-09-14', '2026-06-30', '2026-06-14', '2026-03-31', '2026-03-14', '2025-12-31', '2025-12-14', '2024-12-14', '2023-12-14', '2021-12-14', '2016-12-14', '']);
});

test('T2: the base days on other days', () => {
  expect((['WTD', 'MTD', 'QTD', '6MTD', '9MTD', '1M', '3Q'] as TrPeriod[]).map((p) => trBaseDay(p, '2026-11-16'))).toEqual(['2026-11-15', '2026-10-31', '2026-09-30', '2026-06-30', '2026-03-31', '2026-10-16', '2026-02-16']);
  expect([trBaseDay('6MTD', '2026-10-15'), trBaseDay('9MTD', '2026-10-15')]).toEqual(['2026-06-30', '2026-03-31']);
  expect([trBaseDay('6MTD', '2027-01-20'), trBaseDay('9MTD', '2027-01-20')]).toEqual(['2026-09-30', '2026-06-30']);
  expect(trBaseDay('1M', '2026-03-31')).toBe('2026-02-28');
  expect([trBaseDay('6M', '2026-05-31'), trBaseDay('3Q', '2026-05-31')]).toEqual(['2025-11-30', '2025-08-31']);
});

test('T3: the kinds of rows and the change of the shares', () => {
  const kinds = [buy('2026-01-02', 1, -10), sell('2026-01-02', -1, 10), div('2026-01-02', 1), rin('2026-01-02', 0.1, -1), fee('2026-01-02', -1), xin('2026-01-02', 1), xout('2026-01-02', -1), split('2026-01-02', 1), { ...buy('2026-01-02', 1, -10), cancelled: true }, tx({ date: '2026-01-02' })].map(trRowKind);
  expect(kinds).toEqual(['trade', 'trade', 'income', 'reinvest', 'income', 'inkind', 'inkind', 'corporate', 'none', 'none']);
  expect([trDq(xout('2026-06-01', -10)), trDq(xout('2026-06-01', 10))]).toEqual([-10, -10]);
});

test('T3a: a money move is none whatever its symbol; a JNL share row is corporate', () => {
  expect([trRowKind(tx({ cat: 'X2', sub: 'DP', mnemonic: 'EFT', net: 500 })), trRowKind(tx({ cat: 'ZZ', sub: 'BY', mnemonic: 'JNL', qty: 5 }))]).toEqual(['none', 'corporate']);
  expect([trIsMove(xin('2026-06-02', 10)), trIsMove({ ...xin('2026-06-02', 10), cancelled: true }), trIsMove(tx({ cat: 'ZZ', sub: 'BY', mnemonic: 'JNL', qty: 5 }))]).toEqual([true, false, false]);
});

test('T3b: the ledger key, by symbol, else # and the cusip; a row with neither is in no ledger', () => {
  expect([trKey(tx({ symbol: 'DEMO**' })), trKey(tx({ symbol: '', cusip: 'C0000BILL' })), trKey(tx({ symbol: '' }))]).toEqual(['DEMO', '#C0000BILL', '']);
  const index = trIndex([
    buy('2026-03-02', 10, -1000),
    tx({ symbol: '', cusip: 'C0000BILL', cat: 'IA', sub: 'BY', mnemonic: 'BUY', date: '2026-03-03', qty: 1000, net: -990 }),
    tx({ symbol: '', cat: 'IA', sub: 'BY', mnemonic: 'BUY', date: '2026-03-04', qty: 5, net: -50 }),
  ]);
  expect(Array.from(index.keys())).toEqual(['DEMO', '#C0000BILL']);
  expect(Array.from(index.values()).map((l) => l.length)).toEqual([1, 1]);
});

test('T4 (example A): bought inside the period, a cash dividend', () => {
  const all = run(T4, 10, 1100, 'All');
  expect([all.usd, all.base, all.from, all.clamped, all.why]).toEqual([112, 1000, '2026-04-14', true, 'ok']);
  expect(all.pct!).toBeCloseTo(11.2, 3);
  (['1Y', '5Y', '10Y', 'YTD', '3Q', '9MTD'] as TrPeriod[]).forEach((p) => {
    const c = run(T4, 10, 1100, p);
    expect([c.usd, c.base, c.from]).toEqual([112, 1000, '2026-04-14']);
    expect(c.pct!).toBeCloseTo(11.2, 3);
  });
  const m6 = run(T4, 10, 1100, '6M', { '2026-06-14': 104 });
  expect([m6.usd, m6.base, m6.from, m6.clamped]).toEqual([72, 1040, '2026-06-14', false]);
  expect(m6.pct!).toBeCloseTo(6.9231, 3);
  const no = run(T4, 10, 1100, '6M');
  expect([no.why, no.day, no.usd]).toEqual(['noClose', '2026-06-14', null]);
});

test('T5 (example B): DRIP and cash give the same result at the same prices', () => {
  const drip = T4.concat(rin('2026-09-15', 0.1, -12));
  const c1 = run(T4, 10, 1200, 'All');
  const d1 = run(drip, 10.1, 1212, 'All');
  [c1, d1].forEach((c) => { expect([c.usd, c.base]).toEqual([212, 1000]); expect(c.pct!).toBeCloseTo(21.2, 3); });
  const c2 = run(T4, 10, 1320, 'All');
  const d2 = run(drip, 10.1, 1333.2, 'All');
  expect([c2.usd, d2.usd]).toEqual([332, 333.2]);
  expect(c2.pct!).toBeCloseTo(33.2, 3);
  expect(d2.pct!).toBeCloseTo(33.32, 3);
});

test('T6 (example C): a later buy counts for the part of the time it was in', () => {
  const c = run([buy('2025-12-14', 10, -1000), buy('2026-06-14', 10, -1000)], 20, 2200, 'All');
  expect(c.usd).toBe(200);
  expect(c.base!).toBeCloseTo(1501.3699, 3);
  expect(c.pct!).toBeCloseTo(13.3212, 3);
});

test('T7 (example D): held longer than the period, a buy inside it', () => {
  const rows = [buy('2026-01-05', 10, -900), buy('2026-11-30', 5, -520)];
  const m1 = run(rows, 15, 1650, '1M', { '2026-11-14': 100 });
  expect([m1.usd, m1.clamped]).toEqual([130, false]);
  expect(m1.base!).toBeCloseTo(1242.6667, 3);
  expect(m1.pct!).toBeCloseTo(10.4614, 3);
  const all = run(rows, 15, 1650, 'All');
  expect(all.usd).toBe(230);
  expect(all.base!).toBeCloseTo(921.2245, 3);
  expect(all.pct!).toBeCloseTo(24.9668, 3);
});

test('T8 (example E): sold out and bought again starts at the new buy', () => {
  const rows = [buy('2026-02-02', 10, -500), sell('2026-05-04', -10, 600), buy('2026-08-03', 4, -220)];
  (['All', 'YTD'] as TrPeriod[]).forEach((p) => {
    const c = run(rows, 4, 264, p);
    expect([c.usd, c.from, c.clamped]).toEqual([44, '2026-08-03', true]);
    expect(c.pct!).toBeCloseTo(20, 3);
  });
});

test('T9 (example F): moved between two accounts', () => {
  const rows = [buy('2026-03-02', 10, -1000), xout('2026-06-01', -10, 'A'), xin('2026-06-02', 10, 'B')];
  const both = cell(rows, 10, 1300, 'All', {}, ['A', 'B']);
  expect([both.usd, both.from]).toEqual([300, '2026-03-02']);
  expect(both.pct!).toBeCloseTo(30, 3);
  const b = cell(rows, 10, 1300, 'All', { '2026-06-01': 120 }, ['B']);
  expect([b.usd, b.base, b.from]).toEqual([100, 1200, '2026-06-02']);
  expect(b.pct!).toBeCloseTo(8.3333, 3);
  const none = cell(rows, 10, 1300, 'All', {}, ['B']);
  expect([none.why, none.day]).toEqual(['inkind', '2026-06-02']);
});

test('T9a (example I): shares that came from outside count from their day at its close', () => {
  const rows = [xin('2026-06-02', 10, 'B')];
  const c = cell(rows, 10, 1300, 'All', { '2026-06-02': 120 }, ['A', 'B']);
  expect([c.usd, c.base, c.from, c.clamped, c.parts?.moved]).toEqual([100, 1200, '2026-06-02', true, -1200]);
  expect(c.pct!).toBeCloseTo(8.3333, 3);
  const no = cell(rows, 10, 1300, 'All', {}, ['A', 'B']);
  expect([no.why, no.day]).toEqual(['inkind', '2026-06-02']);
});

test('T9b: an out and an in of one account are no pair, the holding starts anew', () => {
  const rows = [buy('2026-03-02', 10, -1000), xout('2026-06-01', -10, 'A'), xin('2026-06-03', 10, 'A')];
  const c = cell(rows, 10, 1300, 'All', { '2026-06-01': 120, '2026-06-03': 125 });
  expect([c.usd, c.base, c.from]).toEqual([50, 1250, '2026-06-03']);
  expect(c.pct!).toBeCloseTo(4, 3);
  const no = cell(rows, 10, 1300, 'All');
  expect([no.why, no.day]).toEqual(['inkind', '2026-06-03']);
});

test('T9c: rows more than TR_PAIR_DAYS apart are no pair', () => {
  const rows = [buy('2026-03-02', 10, -1000), xout('2026-06-01', -10, 'A'), xin('2026-06-05', 10, 'B')];
  const c = cell(rows, 10, 1300, 'All', { '2026-06-01': 120, '2026-06-05': 124 }, ['A', 'B']);
  expect([c.usd, c.base, c.from]).toEqual([60, 1240, '2026-06-05']);
  expect(c.pct!).toBeCloseTo(4.8387, 3);
});

test('T9d: a move split over two rows is no pair (rule P-A only)', () => {
  const rows = [buy('2026-03-02', 10, -1000), xout('2026-06-01', -10, 'A'), xin('2026-06-02', 6, 'B'), xin('2026-06-02', 4, 'B')];
  const c = cell(rows, 10, 1300, 'All', { '2026-06-01': 120, '2026-06-02': 121 }, ['A', 'B']);
  expect([c.usd, c.base, c.from]).toEqual([90, 1210, '2026-06-02']);
  expect(c.pct!).toBeCloseTo(7.438, 3);
});

test('T10: no number without rows that add up to the shares held', () => {
  expect(run(T4, 11, 1100, 'All').why).toBe('qty');
  expect(run([sell('2026-01-05', -5, 500), buy('2026-02-02', 10, -1000)], 5, 500, 'All').why).toBe('uncovered');
  expect(run([], 3, 300, 'All').why).toBe('noRows');
  expect(run(T4, 10, undefined, 'All').why).toBe('noValue');
});

test('T11: a corporate row: a later split inside a clamped holding is fine, else no number', () => {
  const all = run([buy('2026-02-02', 10, -1000), split('2026-06-01', 10)], 20, 1200, 'All');
  expect(all.usd).toBe(200);
  expect(all.pct!).toBeCloseTo(20, 3);
  const m6 = run([buy('2026-02-02', 10, -1000), split('2026-07-01', 10)], 20, 1200, '6M', { '2026-06-14': 110 });
  expect([m6.why, m6.day]).toEqual(['corporate', '2026-07-01']);
  const first = run([split('2026-06-01', 10)], 10, 1200, 'All');
  expect([first.why, first.day]).toEqual(['corporate', '2026-06-01']);
});

test('T12: no percent when almost all the money left early', () => {
  const a = run([buy('2026-01-05', 10, -1000), sell('2026-01-12', -9, 1900)], 1, 210, 'All');
  expect([a.usd, a.pct]).toEqual([1110, null]);
  const b = run([buy('2026-01-05', 10, -1000), sell('2026-01-12', -9, 1000)], 1, 210, 'All');
  expect([b.usd, b.pct]).toEqual([210, null]);
  expect(b.base!).toBeCloseTo(20.41, 2);
});

test('T13: a buy of today weighs 1', () => {
  const c = run([buy('2026-12-14', 10, -1000)], 10, 1010, 'All');
  expect([c.usd, c.from]).toEqual([10, '2026-12-14']);
  expect(c.pct!).toBeCloseTo(1, 3);
});

test('T14: a fee counts, a cancelled row and a row dated ahead do not', () => {
  const withFee = T4.concat(fee('2026-10-01', -0.35));
  const cancelled = withFee.concat({ ...buy('2026-10-02', 1, -100), cancelled: true });
  const ahead = cancelled.concat(div('2026-12-20', 5));
  [withFee, cancelled, ahead].forEach((rows) => expect(run(rows, 10, 1100, 'All').usd).toBe(111.65));
});

test('T15: bought on the base day: the period starts at its close', () => {
  const rows = [buy('2026-12-07', 10, -1000)];
  const w = run(rows, 10, 1100, '1W', { '2026-12-07': 102 });
  expect([w.usd, w.base, w.clamped]).toEqual([80, 1020, false]);
  expect(w.pct!).toBeCloseTo(7.8431, 3);
  const all = run(rows, 10, 1100, 'All');
  expect(all.usd).toBe(100);
  expect(all.pct!).toBeCloseTo(10, 3);
});

test('T16: a total is the summed dollars over the summed bases', () => {
  const c = (usd: number | null, base: number | null): TrCell => ({ usd, pct: null, base, from: null, clamped: false, why: usd === null ? 'qty' : 'ok' });
  expect(trTotal([c(100, 1000), c(100, 1000)])).toEqual({ usd: 200, pct: 10 });
  expect(trTotal([c(100, 1000), c(100, 1000), c(null, null)])).toEqual({ usd: 200, pct: 10 });
  expect(trTotal([])).toEqual({ usd: null, pct: null });
});

test('T17: the parts of a DRIP cell', () => {
  const d = run(T4.concat(rin('2026-09-15', 0.1, -12)), 10.1, 1212, 'All');
  expect(d.parts).toEqual({ start: 0, value: 1212, bought: 1000, sold: 0, income: 12, reinvested: 12, moved: 0 });
});

test('withTr: cells only on positions, the asked periods only; nothing asked returns the same list', () => {
  const p = (kind: Position['kind'], symbol: string): Position => ({ account: 'A', kind, symbol, description: '', quantity: 10, currentValue: 1100, fields: {} });
  const ps = [p('position', 'DEMO'), p('core', 'CASH')];
  const index = trIndex(T4);
  expect(withTr(ps, index, () => new Set(['A']), [], today, () => null)).toBe(ps);
  const out = withTr(ps, index, () => new Set(['A']), ['All'], today, () => null);
  expect(Object.keys(out[0]!.tr ?? {})).toEqual(['All']);
  expect(out[0]!.tr!.All!.usd).toBe(112);
  expect(out[1]).toBe(ps[1]!);
});
