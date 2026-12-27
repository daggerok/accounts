/// <reference types="bun" />
/// <reference lib="esnext" />
// Made-up rows only (ticker DEMO, accounts A and B), the worked examples of plan personal-perf-columns section 4 and the
// tests T0 to T17 of its section 11; the mergers of plan tr-mergers-link (old security DEMOOLD, cusips 000000000 and
// 111111111), its tests M1 to M10; its splits (DST rows), tests S1 to S9
import { expect, test } from 'bun:test';
import { packCloses, type ClosesStore } from '../../shared/closes';
import { addDays } from '../../shared/dates';
import type { Txn } from '../../shared/transactions';
import type { Position } from '../../shared/model';
import { ALL_PERIODS } from '../../shared/history';
import { TR_PERIODS, trBaseDay, trDq, trIndex, trIsMove, trKey, trLedger, trMergerFrom, trRowKind, trSplitFactor, trSplits, trTotal, totalReturn, trCloseOn, withTr, xirrTotal, type TrCell, type TrPeriod } from './total-return';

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
  totalReturn({ symbol: 'DEMO', rows: trLedger(rows, new Set(scope), day), qty, value, period, today: day, closeOn: (_s, d) => closes[d] ?? null, splits: trSplits(rows, 'DEMO', day) });
const run = (rows: Txn[], qty: number | undefined, value: number | undefined, period: TrPeriod, closes: Closes = {}): TrCell => cell(rows, qty, value, period, closes);
const T4 = [buy('2026-04-14', 10, -1000, 100), div('2026-09-15', 12)];
const dst = (date: string, qty: number, account = 'A'): Txn => tx({ account, date, cat: 'IA', sub: 'DS', mnemonic: 'DST', qty, desc: 'DISTRIBUTION DEMO INC (DEMO) (Cash)' });
const OLD = '000000000';
const old = (p: Partial<Txn>): Txn => tx({ symbol: '', cusip: OLD, ...p });
const oldBuy = (date: string, qty: number, net: number, account = 'A'): Txn => old({ account, date, cat: 'IA', sub: 'BY', qty, net });
const oldDiv = (date: string, net: number): Txn => old({ date, cat: 'DV', sub: 'VP', mnemonic: 'DIV', net });
const oldIn = (date: string, qty: number, account = 'A'): Txn => old({ account, date, cat: 'ZZ', sub: 'BY', mnemonic: 'TFR', qty });
const oldOut = (date: string, qty: number, account = 'A'): Txn => old({ account, date, cat: 'ZZ', sub: 'SL', mnemonic: 'TFR', qty });
const merOut = (date: string, qty: number, net = 0, account = 'A'): Txn => old({ account, date, cat: 'IA', sub: 'MR', mnemonic: 'MER', qty, net, desc: `MERGER MER PAYOUT #REORCM0000000000000 DEMOOLD INC EXCHANGED FOR 0.8 SHARES ... (${OLD}) (Cash)` });
const merIn = (date: string, qty: number, account = 'A'): Txn => tx({ account, date, cusip: '111111111', cat: 'IA', sub: 'MR', mnemonic: 'MER', qty, desc: `MERGER MER FROM ${OLD}#REOR M0000000000001 DEMO INC (DEMO) (Cash)` });
// the chained ledger of DEMO, as withTr reads it
const chained = (rows: Txn[]): Txn[] => trIndex(rows).get('DEMO') ?? [];
const M3 = [oldBuy('2026-01-05', 10, -1000), oldDiv('2026-03-10', 20), merOut('2026-06-01', -10, 100), merIn('2026-06-01', 8)];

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

test('M1: the kinds of merger rows and the old cusip of an in-row', () => {
  expect([merOut('2026-06-01', -10), merOut('2026-06-01', -10, 100), merIn('2026-06-01', 8), old({ cat: 'IA', sub: 'MR', mnemonic: 'MER', net: 5 })].map(trRowKind)).toEqual(['mergerOut', 'mergerOut', 'mergerIn', 'income']);
  expect([trMergerFrom(merIn('2026-06-01', 8)), trMergerFrom(merOut('2026-06-01', -10)), trMergerFrom(buy('2026-01-02', 1, -10))]).toEqual(['000000000', null, null]);
});

test('M2: the ledger of the new ticker takes the rows of the old cusip, the old rows first inside a day', () => {
  const index = trIndex(M3);
  expect(Array.from(index.keys())).toEqual(['#000000000', 'DEMO']);
  expect(index.get('#000000000')!.length).toBe(3);
  const demo = index.get('DEMO')!;
  expect(demo.map((t) => t.date)).toEqual(['2026-01-05', '2026-03-10', '2026-06-01', '2026-06-01']);
  expect([demo[2]!.qty, demo[3]!.qty]).toEqual([-10, 8]);
});

test('M3 (example 1): a carried merger with cash keeps the old buy and dividend', () => {
  const c = cell(chained(M3), 8, 1200, 'All');
  expect([c.usd, c.from, c.clamped, c.why]).toEqual([320, '2026-01-05', true, 'ok']);
  expect(c.base!).toBeCloseTo(942.8571, 3);
  expect(c.pct!).toBeCloseTo(33.9394, 3);
  expect(c.parts).toEqual({ start: 0, value: 1200, bought: 1000, sold: 100, income: 20, reinvested: 0, moved: 0 });
  expect(c.merger).toEqual({ day: '2026-06-01', cusip: '000000000', old: '', carried: true });
});

test('M4 (example 2): the same ticker with a new cusip, 1 to 1, no cash', () => {
  const c = cell(chained([oldBuy('2026-02-02', 10, -1000), merOut('2026-07-02', -10), merIn('2026-07-02', 10), buy('2026-08-03', 5, -600)]), 15, 1950, 'All');
  expect([c.usd, c.from]).toEqual([350, '2026-02-02']);
  expect(c.base!).toBeCloseTo(1253.3333, 3);
  expect(c.pct!).toBeCloseTo(27.9255, 3);
});

test('M5: no earlier buys: fresh, counted from the merger day at its close', () => {
  const rows = chained([merOut('2026-06-01', -10, 100), merIn('2026-06-01', 8)]);
  const no = cell(rows, 8, 1200, 'All');
  expect([no.why, no.day, no.usd]).toEqual(['merger', '2026-06-01', null]);
  const c = cell(rows, 8, 1200, 'All', { '2026-06-01': 130 });
  expect([c.usd, c.base, c.from, c.parts?.moved]).toEqual([160, 1040, '2026-06-01', -1040]);
  expect(c.pct!).toBeCloseTo(15.3846, 3);
  expect(c.merger).toEqual({ day: '2026-06-01', cusip: '000000000', old: '', carried: false });
});

test('M6: old shares moved between two accounts: carried in the merged line, fresh in one account', () => {
  const rows = chained([oldBuy('2026-01-05', 10, -1000, 'B'), oldOut('2026-02-01', -10, 'B'), oldIn('2026-02-02', 10, 'A'), merOut('2026-06-01', -10, 100), merIn('2026-06-01', 8)]);
  const both = cell(rows, 8, 1200, 'All', {}, ['A', 'B']);
  expect([both.usd, both.from]).toEqual([300, '2026-01-05']);
  expect(both.base!).toBeCloseTo(942.8571, 3);
  expect(both.pct!).toBeCloseTo(31.8182, 3);
  const no = cell(rows, 8, 1200, 'All', {}, ['A']);
  expect([no.why, no.day]).toEqual(['merger', '2026-06-01']);
  const a = cell(rows, 8, 1200, 'All', { '2026-06-01': 130 }, ['A']);
  expect([a.usd, a.base]).toEqual([160, 1040]);
});

test('M7: the out-row and the in-row on different days: fresh', () => {
  const c = cell(chained([oldBuy('2026-01-05', 10, -1000), merOut('2026-06-01', -10), merIn('2026-06-03', 8)]), 8, 1200, 'All');
  expect([c.why, c.day]).toEqual(['merger', '2026-06-03']);
});

test('M8: a ticker already held gets more shares by a merger: carried, else never free shares', () => {
  const rows = [buy('2026-01-05', 5, -500), oldBuy('2026-02-02', 10, -1000), merOut('2026-06-01', -10), merIn('2026-06-01', 8)];
  const c = cell(chained(rows), 13, 1950, 'All');
  expect([c.usd, c.from]).toEqual([450, '2026-01-05']);
  expect(c.base!).toBeCloseTo(1418.3673, 3);
  expect(c.pct!).toBeCloseTo(31.7266, 3);
  const no = cell(chained(rows.filter((_, i) => i !== 1)), 13, 1950, 'All');
  expect([no.why, no.day]).toEqual(['merger', '2026-06-01']);
});

test('M9: a move of the new ticker never pairs with a move of the old security', () => {
  const rows = trLedger([buy('2026-03-02', 10, -1000), xout('2026-06-01', -10, 'A'), oldIn('2026-06-02', 10, 'B')], new Set(['A', 'B']), today);
  expect(rows.filter((r) => r.kind === 'inkind').length).toBe(2);
});

test('M10: periods: a merger before the base day is in the start value, one inside has no number, a clamped one counts', () => {
  const rows = chained(M3);
  const m6 = cell(rows, 8, 1200, '6M', { '2026-06-14': 140 });
  expect([m6.usd, m6.base, m6.clamped, m6.merger]).toEqual([80, 1120, false, undefined]);
  expect(m6.pct!).toBeCloseTo(7.1429, 3);
  const m9 = cell(rows, 8, 1200, '9MTD', { '2026-03-31': 100 });
  expect([m9.why, m9.day]).toEqual(['mergerPeriod', '2026-06-01']);
  const ytd = cell(rows, 8, 1200, 'YTD');
  expect([ytd.usd, ytd.from]).toEqual([320, '2026-01-05']);
});

test('S1: a DST row is a split, the old CA SP SPL row stays corporate', () => {
  expect([trRowKind(dst('2026-06-01', 30)), trRowKind(split('2026-06-01', 10))]).toEqual(['split', 'corporate']);
});

test('S2: the splits of a ticker and the factor of a day', () => {
  const b = buy('2026-02-02', 10, -1000);
  expect(trSplits([b, dst('2026-06-01', 30)], 'DEMO', today)).toEqual([{ day: '2026-06-01', ratio: 4 }]);
  const two = trSplits([b, tx({ account: 'B', date: '2026-02-03', cat: 'TR', sub: 'BY', mnemonic: 'BOT', qty: 0.003, net: -1 }), dst('2026-06-01', 30), dst('2026-06-01', 0.008, 'B')], 'DEMO', today);
  expect(two.length).toBe(1);
  expect(two[0]!.ratio).toBeCloseTo(4, 3);
  const sp = [{ day: '2026-06-01', ratio: 4 }, { day: '2026-09-01', ratio: 2 }];
  expect(['2026-01-01', '2026-06-01', '2026-07-01', '2026-09-01'].map((d) => trSplitFactor(sp, d))).toEqual([8, 2, 2, 1]);
});

test('S3 (example 3): a move before a split is priced at the adjusted close', () => {
  const c = cell([xin('2026-03-02', 10, 'B'), dst('2026-06-01', 30, 'B')], 40, 1300, 'All', { '2026-03-02': 30 }, ['B']);
  expect([c.usd, c.base, c.from, c.parts?.moved]).toEqual([100, 1200, '2026-03-02', -1200]);
  expect(c.pct).toBeCloseTo(8.3333, 3);
});

test('S4: a move with its own price takes no factor', () => {
  const c = cell([{ ...xin('2026-03-02', 10, 'B'), price: 120 }, dst('2026-06-01', 30, 'B')], 40, 1300, 'All', {}, ['B']);
  expect([c.usd, c.base]).toEqual([100, 1200]);
});

test('S5: the start value of a period takes the split factor', () => {
  const c = cell([buy('2026-02-02', 10, -1000), dst('2026-07-01', 10)], 20, 1200, '6M', { '2026-06-14': 55 });
  expect([c.usd, c.base, c.clamped]).toEqual([100, 1100, false]);
  expect(c.pct).toBeCloseTo(9.0909, 3);
});

test('S6: a split as the first row of a holding: no number', () => {
  const c = cell([dst('2026-06-01', 10)], 10, 1200, 'All');
  expect([c.why, c.day]).toEqual(['corporate', '2026-06-01']);
});

test('S7: a split later in a holding changes nothing', () => {
  const c = cell([buy('2026-02-02', 10, -1000), dst('2026-06-01', 10)], 20, 1200, 'All');
  expect(c.usd).toBe(200);
  expect(c.pct).toBe(20);
});

test('S8: a split whose ratio cannot be worked out: no number', () => {
  const c = cell([xin('2026-03-02', 10, 'B'), dst('2026-06-01', 30, 'C')], 10, 1300, 'All', { '2026-03-02': 30 }, ['B']);
  expect([c.why, c.day]).toEqual(['corporate', '2026-06-01']);
});

test('S9: a split of the old security inside a carried merger', () => {
  const rows = [oldBuy('2026-01-05', 5, -1000), old({ date: '2026-03-02', cat: 'IA', sub: 'DS', mnemonic: 'DST', qty: 5 }), merOut('2026-06-01', -10, 100), merIn('2026-06-01', 8)];
  const c = cell(chained(rows), 8, 1200, 'All');
  expect([c.usd, c.merger?.carried]).toEqual([300, true]);
  expect(c.base).toBeCloseTo(942.8571, 3);
  expect(c.pct).toBeCloseTo(31.8182, 3);
});

// XIRR and TWR of a cell (owner 2026-12-22), made-up rows
const rated = (rows: Txn[], qty: number, value: number, period: TrPeriod, closes: Closes = {}, day = today) =>
  totalReturn({ symbol: 'DEMO', rows: trLedger(rows, new Set(['A']), day), qty, value, period, today: day, closeOn: (_s, d) => closes[d] ?? null, splits: trSplits(rows, 'DEMO', day), rates: true }).rates!;

test('R1: the rates only when asked; one buy held a year: XIRR = TWR = the price change', () => {
  const rows = [buy('2025-12-14', 10, -1000)];
  expect(run(rows, 10, 1100, 'All').rates).toBeUndefined();
  const r = rated(rows, 10, 1100, 'All');
  expect(r.xirr!.annual).toBe(true);
  expect(r.xirr!.pct).toBeCloseTo(10, 6);
  expect(r.twr!).toBeCloseTo(10, 9);
  expect(r.days).toBe(365);
});

test('R2: a big buy at the top: TWR keeps the ticker\'s own 0%, XIRR shows the loss of the money', () => {
  // 1 share at 100, 9 more at 200, the price back at 100: 1900 paid, 1000 left
  const r = rated([buy('2025-12-14', 1, -100), buy('2026-06-14', 9, -1800)], 10, 1000, 'All');
  expect(r.twr!).toBeCloseTo(0, 9);
  expect(r.xirr!.pct).toBeLessThan(-50);
});

test('R3: a dividend is a result of the ticker, over the value of the shares on its day; reinvested priced by the reinvestment', () => {
  // 10 shares, 20 dollars at a price of 100 = 2% on top of 10%
  expect(rated([buy('2025-12-14', 10, -1000), div('2026-06-15', 20)], 10, 1100, 'All', { '2026-06-15': 100 }).twr!).toBeCloseTo(12.2, 9);
  // the same reinvested at 100 needs no close: 10.2 shares now worth 110 each
  expect(rated([buy('2025-12-14', 10, -1000), div('2026-06-15', 20), rin('2026-06-15', 0.2, -20)], 10.2, 1122, 'All').twr!).toBeCloseTo(12.2, 9);
  // no price on the day: no TWR and the day is named, the XIRR stays
  const none = rated([buy('2025-12-14', 10, -1000), div('2026-06-15', 20)], 10, 1100, 'All');
  expect(none).toMatchObject({ twr: null, twrWhy: 'noClose', twrDay: '2026-06-15' });
  expect(none.xirr!.pct).toBeGreaterThan(12);
});

test('R4: a period inside the holding starts at the close of its base day; a younger holding at its first buy, under a year not annual', () => {
  const rows = [buy('2024-01-10', 10, -500), sell('2026-03-02', -5, 600)];
  const r = rated(rows, 5, 660, '1Y', { '2025-12-14': 110 });
  expect(r.twr!).toBeCloseTo(20, 9); // 132 over 110, the sale moves nothing
  expect(r.money).toEqual([{ date: '2025-12-14', net: -1100 }, { date: '2026-03-02', net: 600 }, { date: today, net: 660 }]);
  const young = rated([buy('2026-09-05', 10, -1000)], 10, 1050, '1Y');
  expect(young.xirr).toMatchObject({ annual: false, days: 100 });
  expect(young.xirr!.pct).toBeCloseTo(5, 6);
  expect(young.twr!).toBeCloseTo(5, 9);
});

test('R5: a stock split changes nothing: 10 shares at 100, two for one, 20 at 55 = 10%; a dividend before it counts on the old shares', () => {
  expect(rated([buy('2025-12-14', 10, -1000), dst('2026-06-01', 10)], 20, 1100, 'All').twr!).toBeCloseTo(10, 9);
  // the closes are split-adjusted: 50 on the day of the dividend = 100 then
  expect(rated([buy('2025-12-14', 10, -1000), div('2026-03-02', 20), dst('2026-06-01', 10)], 20, 1100, 'All', { '2026-03-02': 50 }).twr!).toBeCloseTo(12.2, 9);
});

test('R6: no made-up numbers: a merger or an unknown corporate action has no TWR, a cell with no total return has no rates at all', () => {
  const cellOf = (rows: Txn[], qty: number, value: number) => totalReturn({ symbol: 'DEMO', rows: trLedger(rows, new Set(['A']), today), qty, value, period: 'All', today, closeOn: () => null, rates: true });
  const merged = cellOf(chained(M3), 8, 1000);
  expect(merged.why).toBe('ok');
  expect(merged.rates).toMatchObject({ twr: null, twrWhy: 'merger', twrDay: '2026-06-01' });
  expect(merged.rates!.xirr).not.toBeNull();
  expect(cellOf([buy('2026-02-02', 10, -1000), split('2026-06-01', 10)], 20, 1200).rates).toMatchObject({ twr: null, twrWhy: 'corporate' });
  expect(cellOf([buy('2026-02-02', 10, -1000)], 12, 1200)).toMatchObject({ why: 'qty', usd: null }); // the shares do not add up
  expect(cellOf([buy('2026-02-02', 10, -1000)], 12, 1200).rates).toBeUndefined();
  expect(cellOf([xin('2026-02-02', 10)], 10, 1200)).toMatchObject({ why: 'inkind' }); // moved in with no price
});

test('R7: xirrTotal puts the money of the lines together, never an average of the rates', () => {
  const a = rated([buy('2025-12-14', 10, -1000)], 10, 1100, 'All');
  const b = rated([buy('2025-12-14', 10, -3000)], 10, 2700, 'All');
  expect(xirrTotal([{ rates: a }, undefined, { rates: b }])!.pct).toBeCloseTo(-5, 6); // 4000 -> 3800
  expect(xirrTotal([undefined, {}])).toBeNull();
});

test('R8: withTr works the rates out only for the periods asked', () => {
  const p = { account: 'A', kind: 'position', symbol: 'DEMO', description: '', quantity: 10, currentValue: 1100, fields: {} } as Position;
  const [out] = withTr([p], trIndex([buy('2025-12-14', 10, -1000)]), () => new Set(['A']), ['1Y', 'All'], today, () => 100, ['All']);
  expect(out!.tr!.All!.rates).toBeDefined();
  expect(out!.tr!['1Y']!.rates).toBeUndefined();
});

test('closes from 300 days back change no return of a recent buy', () => {
  const rows = [buy('2026-11-30', 10, -1000, 100), div('2026-12-08', 5)];
  const index = trIndex(rows);
  // every weekday closes at a price of its own
  const store = (from: string): ClosesStore => {
    const bars: Array<{ date: string; close: number }> = [];
    for (let d = from; d <= today; d = addDays(d, 1)) if (![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) bars.push({ date: d, close: d < '2026-11-30' ? 50 : 100 + Number(d.slice(8)) / 100 });
    return { version: 1, at: '', symbols: { DEMO: packCloses(bars)!, SPY: packCloses(bars)! }, asked: {} };
  };
  const periods = [...TR_PERIODS, '2D', '3D', '2W', '4M'] as const;
  const cells = (from: string) => periods.map((period) => totalReturn({ symbol: 'DEMO', rows: trLedger(index.get('DEMO'), new Set(['A']), today), qty: 10, value: 1100, period, today, closeOn: trCloseOn(store(from), index), rates: true }));
  const long = cells(addDays(today, -300));
  expect(long).toEqual(cells('2026-11-20'));
  expect(long.every((c) => c.why === 'ok')).toBe(true);
});
