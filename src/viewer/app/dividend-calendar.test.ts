/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import type { Txn } from '../../shared/transactions';
import { byStatus, calendarPayments, clampOffset, dayPayments, exDates, monthGrid, monthSums, openMonth, stats, earliestOffset, exOnly, pickDay, cellSum, stepMonth, yearMonths } from './dividend-calendar';

const pos = (symbol: string, extra: Partial<Position>): Position => ({ account: 'X00001111', kind: 'position', symbol, description: `Demo ${symbol}`, fields: {}, ...extra });
const tx = (p: Partial<Txn>): Txn => ({ account: 'X00001111', date: '2026-12-10', mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'AAAA', qty: 0, net: 10, desc: 'DIVIDEND RECEIVED', cancelled: false, ...p } as Txn);
const numbers = new Set(['X00001111']);
const today = '2026-12-21';
const ps: Position[] = [
  pos('AAAA', { quantity: 10, dividendAmount: 1, paymentFrequency: 'Quarterly', payDate: '2026-12-30', lastPrice: 100, estAnnualIncome: 40 }),
  pos('BBBB', { quantity: 100, paymentFrequency: 'Monthly', payDate: '2027-01-05', estAnnualIncome: 120 }),
  pos('CCCC', { quantity: 5 }),
];

test('yearMonths: twelve months from this one, moved by the offset', () => {
  expect(yearMonths(today, 0)).toEqual(['2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08', '2027-09', '2027-10', '2027-11']);
  expect(yearMonths(today, -12)[0]).toBe('2025-12');
  expect(clampOffset(40, -12)).toBe(12);
  expect(clampOffset(-40, -30)).toBe(-30);
});

test('declared is the pay date with the dividend of Fidelity, the later steps and an amount worked out are estimated', () => {
  const p = calendarPayments(ps, [], numbers, today, '2026-12-01', '2027-04-30');
  const a = p.filter((x) => x.symbol === 'AAAA').map((x) => [x.date, x.usd, x.status]);
  expect(a).toEqual([['2026-12-30', 10, 'declared'], ['2027-03-30', 10, 'estimated']]);
  const b = p.filter((x) => x.symbol === 'BBBB').map((x) => [x.date, x.usd, x.status]);
  expect(b).toEqual([['2027-01-05', 10, 'estimated'], ['2027-02-05', 10, 'estimated'], ['2027-03-05', 10, 'estimated'], ['2027-04-05', 10, 'estimated']]);
  expect(p.some((x) => x.symbol === 'CCCC')).toBe(false);
  expect(p[0]!.rate).toBeCloseTo(4, 5);
});

test('received: the dividends of the history up to today in the shown accounts, summed by symbol and day', () => {
  const rows = [tx({}), tx({ net: 5 }), tx({ account: 'X00002222' }), tx({ date: '2026-12-22' }), tx({ mnemonic: 'INT', symbol: 'CORE', cat: 'IN', desc: 'INTEREST EARNED' } as Partial<Txn>)];
  const p = calendarPayments([], rows, numbers, today, '2026-12-01', '2026-12-31').filter((x) => x.status === 'received');
  expect(p.map((x) => [x.symbol, x.date, x.usd])).toEqual([['AAAA', '2026-12-10', 15]]);
});

test('nothing of the future before today, and the period start cuts the past', () => {
  const p = calendarPayments(ps, [tx({ date: '2026-10-01' })], numbers, today, '2026-12-01', '2026-12-31');
  expect(p.map((x) => x.status)).toEqual(['declared']);
});

test('a dividend due today that is not booked yet is still to come; once booked it is received, per account', () => {
  const due = [pos('AAAA', { quantity: 10, dividendAmount: 1, paymentFrequency: 'Quarterly', payDate: today }), pos('AAAA', { account: 'X00002222', quantity: 5, dividendAmount: 1, paymentFrequency: 'Quarterly', payDate: today })];
  const both = new Set(['X00001111', 'X00002222']);
  const of = (rows: Txn[]) => calendarPayments(due, rows, both, today, '2026-12-01', '2026-12-31');
  const flat = (rows: Txn[]) => of(rows).map((x) => [x.date, x.usd, x.status]);
  expect(flat([])).toEqual([[today, 15, 'declared']]);
  expect(stats(0, of([])).toReceive).toBe(15);
  // the first account has it, the second still waits
  expect(flat([tx({ date: today })]).sort()).toEqual([[today, 10, 'received'], [today, 5, 'declared']]);
  expect(stats(0, of([tx({ date: today })])).toReceive).toBe(5);
  const all = [tx({ date: today }), tx({ date: today, account: 'X00002222', net: 5 })];
  expect(flat(all)).toEqual([[today, 15, 'received']]);
  expect(stats(0, of(all)).toReceive).toBe(0);
});

test('month sums by status, status filter and stats', () => {
  const p = calendarPayments(ps, [tx({})], numbers, today, '2026-12-01', '2027-04-30');
  const sums = monthSums(p, ['2026-12', '2027-01']);
  expect(sums).toEqual([{ month: '2026-12', usd: 20, received: 10, declared: 10, estimated: 0 }, { month: '2027-01', usd: 10, received: 0, declared: 0, estimated: 10 }]);
  expect(byStatus(p, 'declared').length).toBe(1);
  expect(byStatus(p, 'all').length).toBe(p.length);
  expect(stats(120, p)).toEqual({ annual: 120, monthly: 10, daily: 0.33, toReceive: 60 });
});

test('monthGrid: whole weeks, Sunday first, the neighbour days marked', () => {
  const g = monthGrid('2026-12');
  expect(g.length).toBe(5);
  expect(g.every((w) => w.length === 7)).toBe(true);
  expect(g[0]![0]).toEqual({ date: '2026-11-29', inMonth: false });
  expect(g[0]![2]).toEqual({ date: '2026-12-01', inMonth: true });
  expect(g[4]![6]).toEqual({ date: '2027-01-02', inMonth: false });
  expect(monthGrid('2026-02').length).toBe(4);
});

test('dayPayments sums each day of the month; stepMonth and openMonth stay in the period', () => {
  const p = calendarPayments(ps, [], numbers, today, '2026-12-01', '2027-04-30');
  const d = dayPayments(p, '2027-01');
  expect(Array.from(d.keys())).toEqual(['2027-01-05']);
  expect(d.get('2027-01-05')!.usd).toBe(10);
  const months = yearMonths(today, 0);
  expect(openMonth(today, months)).toBe('2026-12');
  expect(openMonth(today, yearMonths(today, 6))).toBe('2027-06');
});

test('ex dates: only those of Fidelity inside the period, summed across accounts, never a payment', () => {
  const held = { quantity: 10, dividendAmount: 1, paymentFrequency: 'Quarterly', exDate: '2026-12-28', payDate: '2027-01-15' };
  const own = [pos('AAAA', held), pos('AAAA', { ...held, account: 'X00002222' }), pos('BBBB', { quantity: 1, exDate: '2026-12-29', payDate: '2026-10-01' }), pos('CCCC', { quantity: 5 })];
  expect(exDates(own, '2026-12-01', '2027-11-30')).toEqual([
    { symbol: 'AAAA', description: 'Demo AAAA', date: '2026-12-28', type: '', frequency: 'Quarterly', payDate: '2027-01-15', payout: 20 },
    { symbol: 'BBBB', description: 'Demo BBBB', date: '2026-12-29', type: '', frequency: '', payDate: undefined, payout: undefined },
  ]);
  expect(exDates(own, '2027-01-01', '2027-11-30')).toEqual([]);
  const paid = calendarPayments(own, [], numbers, today, '2026-12-01', '2027-04-30');
  expect(paid.map((p) => [p.date, p.usd, p.exDate])).toEqual([['2027-01-15', 20, '2026-12-28'], ['2027-04-15', 20, undefined]]);
});

test('stepMonth moves the period with the month and stops at the history and a year ahead', () => {
  expect(stepMonth('2026-12', 1, '2026-12-21', 0, -30)).toEqual({ month: '2027-01', offset: 0 });
  expect(stepMonth('2026-12', -1, '2026-12-21', 0, -30)).toEqual({ month: '2026-11', offset: -1 });
  expect(stepMonth('2027-11', 1, '2026-12-21', 0, -30)).toEqual({ month: '2027-12', offset: 1 });
  expect(stepMonth('2026-12', -1, '2026-12-21', 0, 0)).toEqual({ month: '2026-12', offset: 0 });
  expect(stepMonth('2028-11', 1, '2026-12-21', 12, 0)).toEqual({ month: '2028-11', offset: 12 });
});

test('earliestOffset: the month of the first dividend of the shown accounts, 0 with none', () => {
  const tx = (date: string, account: string) => ({ account, date, cat: 'DV', dir: 'D', mnemonic: 'DIV', symbol: 'AAAA', net: 1, desc: 'DIVIDEND RECEIVED', cancelled: false }) as unknown as Txn;
  const rows = [tx('2025-06-10', 'X00001111'), tx('2020-01-10', 'X00009999')];
  expect(earliestOffset(rows, new Set(['X00001111']), '2026-12-21')).toBe(-18);
  expect(earliestOffset([], new Set(['X00001111']), '2026-12-21')).toBe(0);
});

test('exOnly: the ex dates of the month no payment carries', () => {
  const e = (symbol: string, date: string) => ({ symbol, description: '', date, type: '', frequency: '' });
  const p = { symbol: 'AAAA', description: '', date: '2026-12-30', usd: 1, status: 'declared' as const, type: '', frequency: '', exDate: '2026-12-23' };
  expect(exOnly([e('AAAA', '2026-12-23'), e('BBBB', '2026-12-28'), e('BBBB', '2027-01-02')], [p], '2026-12').map((x) => x.symbol)).toEqual(['BBBB']);
});

test('pickDay: the tapped day, else today, the next, the latest before it; another month its first', () => {
  const marked = ['2026-12-05', '2026-12-28', '2026-12-31', '2027-01-09', '2027-01-03'];
  expect(pickDay('2026-12', '2026-12-28', marked, null)).toBe('2026-12-28');
  expect(pickDay('2026-12', '2026-12-21', marked, null)).toBe('2026-12-28');
  expect(pickDay('2026-12', '2026-12-21', ['2026-12-05', '2026-12-09'], null)).toBe('2026-12-09');
  expect(pickDay('2027-01', '2026-12-21', marked, null)).toBe('2027-01-03');
  expect(pickDay('2026-12', '2026-12-21', marked, '2026-12-02')).toBe('2026-12-02');
  expect(pickDay('2027-01', '2026-12-21', marked, '2026-12-02')).toBe('2027-01-03');
  expect(pickDay('2027-02', '2026-12-21', marked, null)).toBeNull();
});

test('cellSum: whole dollars, short from $10,000 so it fits a narrow day', () => {
  expect([0, 113.5, 2265.4, 9999.4].map(cellSum)).toEqual(['$0', '$114', '$2,265', '$9,999']);
  expect([9999.6, 12345, 99_960, 123_456, 999_600, 1_234_567].map(cellSum)).toEqual(['$10K', '$12.3K', '$100K', '$123K', '$1M', '$1.2M']);
  expect(cellSum(-42.2)).toBe('-$42');
});
