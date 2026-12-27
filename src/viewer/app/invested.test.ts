/// <reference types="bun" />
/// <reference lib="esnext" />
// Invested: what counts as money put in or taken out, the sums by account and period, the percent, the check against
// Fidelity's own numbers. Made-up accounts and amounts only
import { expect, test } from 'bun:test';
import type { Account } from '../../shared/model';
import type { Performance, PerfFlow } from '../../shared/performance';
import type { Txn } from '../../shared/transactions';
import { invested, investedRows, investedTotal, isSuspect, moneyMoves, moveKind, moveLines, sharePrices, suspectRows, type CloseOf } from './invested';
import { fidelityFlows } from './pnl';

const txn = (account: string, date: string, cat: string, sub: string, mnemonic: string, net: number, cancelled = false): Txn =>
  ({ account, date, cat, sub, mnemonic, dir: net > 0 ? 'D' : 'W', symbol: '', qty: 0, net, desc: '', cancelled });
const row = (cat: string, sub: string, mnemonic: string, net: number, more: Partial<Txn> = {}): Txn => ({ ...txn('A', '2026-03-05', cat, sub, mnemonic, net), ...more });
const ALL = ['0000-01-01', '9999-12-31'] as const;

const HISTORY = {
  A: [{ date: '2026-01-02', value: 1000 }, { date: '2026-03-02', value: 1050 }, { date: '2026-04-01', value: 860 }],
  B: [{ date: '2026-03-02', value: 5000 }, { date: '2026-04-01', value: 5300 }],
};
const ROWS = [
  txn('A', '2026-03-20', 'X1', 'OC', 'TFR', -200), txn('B', '2026-03-20', 'X1', 'OC', 'TFR', 200), txn('B', '2026-03-25', 'X2', 'DP', 'ETF', 50),
  txn('A', '2026-03-10', 'DV', 'VP', 'DIV', 10), txn('B', '2026-03-02', 'X2', 'DP', 'ETF', 5000),
];
const shares = (date: string, qty: number, symbol = 'X'): Txn => ({ ...txn('A', date, 'ZZ', 'BY', 'TFR', 0), qty, symbol });
const SHARES_HISTORY = { A: [{ date: '2026-02-27', value: 1000 }, { date: '2026-03-02', value: 4400 }, { date: '2026-04-01', value: 4500 }] };
const SHARES_ROWS = [shares('2026-03-02', 10), shares('2026-03-02', 5), txn('A', '2026-03-02', 'X2', 'DP', 'ETF', 400), txn('A', '2026-03-10', 'IA', 'OC', 'CYC', 0)];
const WIRE = { ...txn('A', '2026-03-22', 'X9', 'OC', 'JNL', -50), desc: 'JOURNALED WIRE OUT (Cash)' };

const account = (number: string, balance: number): Account => ({ number, name: `Demo ${number}`, group: '', type: '', balance }) as Account;
const life = (begin: number, deposits: number, withdrawals: number): PerfFlow => ({ start: '', end: '', begin, endBalance: 0, deposits, withdrawals, dividends: 0, interest: 0, fees: 0, market: 0, gain: 0 });
const perf = (b = 0): Performance => ({ asOf: '2026-04-01', accounts: { A: { LIFE: life(0, 1000, 200) }, B: { LIFE: life(b, 5250, 0) } } });
const TODAY = '2026-04-01';

test('the kind of a move by its codes', () => {
  expect([row('X2', 'DP', 'ETF', 100), row('X1', 'OC', 'TFR', -50), row('IA', 'OC', 'CYC', 7500), row('IA', 'OC', 'PYC', 7000), row('ZZ', 'BY', 'TFR', 0, { qty: 10 }), row('ZZ', 'SL', 'TFR', 0, { qty: -10 })].map(moveKind))
    .toEqual(['bank', 'cash', 'ira', 'ira', 'shares', 'shares']);
  expect([row('X2', 'DP', 'ETF', 100, { cancelled: true }), row('DV', 'VP', 'DIV', 5), row('IA', 'BY', 'BOT', -90), row('ZZ', 'BY', 'TFR', -5, { qty: 10 })].map(moveKind)).toEqual([null, null, null, null]);
});

test('a row that looks like a move but is of no known kind is a suspect; results and known kinds are not', () => {
  expect([WIRE, row('X2', 'WD', 'ETF', -300, { desc: 'Electronic Funds Transfer Paid (Cash)' }), row('IA', 'OC', 'XXX', -500, { desc: 'NORMAL DISTRIBUTION (Cash)' }), row('ZZ', 'BY', 'TFR', -5, { qty: 10 })].map(isSuspect)).toEqual([true, true, true, true]);
  expect([
    row('X2', 'DP', 'ETF', 100), row('DV', 'VP', 'DIV', 5, { desc: 'DIVIDEND RECEIVED' }), row('IA', 'OC', 'DIV', 3, { desc: 'DIVIDEND RECEIVED' }), row('TR', 'BY', 'BOT', -160, { desc: 'YOU BOUGHT' }),
    row('DV', 'VP', 'CGD', 12, { desc: 'LONG-TERM CAP GAIN DISTRIBUTION' }), { ...WIRE, cancelled: true }, row('X9', 'OC', 'JNL', 0),
    // a stock split and a merger change shares inside the account; a word that only starts like a move
    row('IA', 'DS', 'DST', 0, { qty: 5, desc: 'DISTRIBUTION' }), row('IA', 'MR', 'MER', 0, { qty: 5, desc: 'MERGER CONVERSION' }), row('ZZ', 'XX', 'YYY', -3, { desc: 'DEPOSITARY RECEIPT' }),
  ].map(isSuspect)).toEqual(Array(10).fill(false));
});

test('the moves of two accounts: the opening, then what came after it; the P&L reads the same moves', () => {
  const moves = moneyMoves(HISTORY, ['A', 'B'], ROWS);
  expect(moves.map((m) => [m.account, m.kind, m.date, m.amount, m.exact])).toEqual([
    ['A', 'opening', '2026-01-02', 1000, true], ['A', 'cash', '2026-03-20', -200, true],
    ['B', 'opening', '2026-03-02', 5000, true], ['B', 'cash', '2026-03-20', 200, true], ['B', 'bank', '2026-03-25', 50, true],
  ]);
  expect(new Set(moves.map((m) => m.id)).size).toBe(5);
  expect(invested(moves, null, ...ALL)).toEqual({ opening: 6000, bank: 50, ira: 0, cash: 0, shares: 0, total: 6050, estimated: false });
  expect(invested(moves, 'A', ...ALL)).toMatchObject({ total: 800, opening: 1000, cash: -200 });
  expect(invested(moves, 'B', '2026-03-01', '2026-03-31')).toMatchObject({ total: 5250, opening: 5000, bank: 50, cash: 200 });
  expect(invested(moves, 'A', '2026-03-01', '2026-03-31')).toMatchObject({ total: -200, opening: 0 });
  expect(invested(moves, null, '2026-04-01', '2026-04-30').total).toBe(0);
  expect(fidelityFlows(HISTORY, ['A', 'B'], ROWS)).toEqual([{ date: '2026-01-02', net: 1000 }, { date: '2026-03-20', net: -200 }, { date: '2026-03-02', net: 5000 }, { date: '2026-03-20', net: 200 }, { date: '2026-03-25', net: 50 }]);
  expect(moneyMoves({}, ['A'], ROWS)).toEqual([]);
});

test('shares moved in: one estimated move a day, the balance change less the cash of that day', () => {
  const moves = moneyMoves(SHARES_HISTORY, ['A'], SHARES_ROWS);
  expect(moves.map((m) => [m.kind, m.amount])).toEqual([['opening', 1000], ['bank', 400], ['ira', 0], ['shares', 3000]]);
  expect(moves[3]).toMatchObject({ date: '2026-03-02', exact: false, symbol: 'X' });
  expect(invested(moves, null, ...ALL)).toMatchObject({ total: 4400, shares: 3000, estimated: true });
  expect(fidelityFlows(SHARES_HISTORY, ['A'], SHARES_ROWS)).toEqual([{ date: '2026-02-27', net: 1000 }, { date: '2026-03-02', net: 400 }, { date: '2026-03-10', net: 0 }, { date: '2026-03-02', net: 3000 }]);
  // two days with no balance between them (Feb 28, Mar 2) are one move, the change is not counted twice
  const twice = moneyMoves(SHARES_HISTORY, ['A'], [shares('2026-02-28', 10), shares('2026-03-02', 5, 'Y')]);
  expect(twice.map((m) => [m.kind, m.date, m.amount, m.symbol])).toEqual([['opening', '2026-02-27', 1000, undefined], ['shares', '2026-03-02', 3400, 'X, Y']]);
});

test('what is not counted is listed: an unknown kind, and shares moved after the last daily balance', () => {
  const rows = ROWS.concat(WIRE);
  expect(suspectRows(HISTORY, ['A', 'B'], rows)).toEqual([WIRE]);
  expect(invested(moneyMoves(HISTORY, ['A', 'B'], rows), 'A', ...ALL).total).toBe(800);
  // before or on the opening day it is inside the opening; an account not shown has no line
  expect(suspectRows(HISTORY, ['A'], [{ ...WIRE, date: '2026-01-02' }])).toEqual([]);
  expect(suspectRows(HISTORY, ['B'], rows)).toEqual([]);
  const late = shares('2026-04-02', 10);
  expect(suspectRows(SHARES_HISTORY, ['A'], [late, shares('2026-03-02', 1)])).toEqual([late]);
  expect(moneyMoves(SHARES_HISTORY, ['A'], [late]).length).toBe(1);
  const lines = moveLines(moneyMoves(HISTORY, ['A'], rows), [WIRE]);
  expect(lines.map((l) => [l.date, l.kind, l.amount])).toEqual([['2026-03-22', 'not-counted', null], ['2026-03-20', 'cash', -200], ['2026-01-02', 'opening', 1000]]);
});

test('per account: Invested, its percent and the difference from Fidelity; the total from the summed dollars', () => {
  const moves = moneyMoves(HISTORY, ['A', 'B'], ROWS);
  const both = [account('A', 860), account('B', 5300)];
  const rows = investedRows(both, moves, perf(), [WIRE], TODAY);
  expect(rows[0]).toMatchObject({ account: 'A', invested: 800, balance: 860, fidelity: 800, diff: 0, estimated: false, suspects: 1 });
  expect(rows[0]!.pct).toBeCloseTo(7.5, 4);
  expect(rows[1]).toMatchObject({ invested: 5250, fidelity: 5250, diff: 0, suspects: 0 });
  expect(rows[1]!.pct).toBeCloseTo(0.95238, 4);
  const total = investedTotal(rows);
  expect(total).toMatchObject({ invested: 6050, balance: 6160, fidelity: 6050, diff: 0, suspects: 1 });
  expect(total.pct).toBeCloseTo(1.81818, 4);
  expect(investedRows(both, moves, perf(100), [], TODAY)[1]).toMatchObject({ fidelity: 5350, diff: -100 });
  expect(investedTotal(investedRows(both, moves, perf(100), [], TODAY))).toMatchObject({ fidelity: 6150, diff: -100 });
  expect(investedTotal(investedRows(both, moves, undefined, [], TODAY))).toMatchObject({ fidelity: null, diff: null });
});

test('the percent: below the money put in it is negative, none when nothing is left in or an opening is not known', () => {
  const total = (accounts: Account[], history: Parameters<typeof moneyMoves>[0], rows: Txn[]) => investedTotal(investedRows(accounts, moneyMoves(history, accounts.map((a) => a.number), rows), undefined, [], TODAY));
  const C = { C: [{ date: '2026-01-02', value: 1000 }, { date: '2026-03-02', value: 300 }] };
  const out = (net: number) => txn('C', '2026-02-10', 'X2', 'DP', 'ETF', net);
  expect(total([account('A', 860)], HISTORY, ROWS).pct).toBeCloseTo(7.5, 4);
  expect(total([account('A', 700)], HISTORY, ROWS).pct).toBeCloseTo(-12.5, 4);
  expect(total([account('C', 300)], C, [out(-1500)])).toMatchObject({ invested: -500, pct: null });
  expect(total([account('C', 300)], C, [out(-1000)])).toMatchObject({ invested: 0, pct: null });
  expect(total([account('A', 860), account('D', 40)], HISTORY, ROWS)).toMatchObject({ invested: 800, balance: 900, pct: null });
  expect(investedRows([account('D', 40)], [], undefined, [], TODAY)[0]).toMatchObject({ invested: null, pct: null });
  expect(total([account('D', 40)], HISTORY, ROWS)).toMatchObject({ invested: null, pct: null });
  const mixed = total([account('A', 860), account('C', 300)], { ...HISTORY, ...C }, ROWS.concat(out(-1500)));
  expect(mixed).toMatchObject({ invested: 300, balance: 1160 });
  expect(mixed.pct).toBeCloseTo(286.66667, 4);
});

// made-up closes: X is 100 on every day, Y has none
const closeOf: CloseOf = (symbol) => (symbol === 'X' ? 100 : null);
const out = (date: string, qty: number, symbol = 'X'): Txn => ({ ...shares(date, qty, symbol), sub: 'SL' });
const split = (date: string, qty: number): Txn => ({ ...txn('A', date, 'IA', 'DS', 'DST', 0), qty, symbol: 'X' });

test('a share transfer with a close is its own exact move: shares times the close, minus when they went out', () => {
  const moves = moneyMoves(SHARES_HISTORY, ['A'], [shares('2026-03-02', 10), out('2026-03-10', -2.5)], closeOf);
  expect(moves.slice(1).map((m) => [m.kind, m.date, m.amount, m.qty, m.price, m.exact, m.symbol])).toEqual([['shares', '2026-03-02', 1000, 10, 100, true, 'X'], ['shares', '2026-03-10', -250, -2.5, 100, true, 'X']]);
  expect(invested(moves, null, ...ALL)).toMatchObject({ total: 1750, shares: 750, estimated: false });
  expect(moveLines(moves, [])[0]).toMatchObject({ qty: -2.5, price: 100 });
  // a positive quantity on an out row is out as well
  expect(sharePrices([], closeOf)(out('2026-03-10', 3))).toEqual({ qty: -3, price: 100, amount: -300 });
});

test('priced, unpriced and cash on one day: the estimate leaves out what is already counted', () => {
  const rows = [shares('2026-03-02', 10), shares('2026-03-02', 5, 'Y'), txn('A', '2026-03-02', 'X2', 'DP', 'ETF', 400)];
  const moves = moneyMoves(SHARES_HISTORY, ['A'], rows, closeOf);
  expect(moves.slice(1).map((m) => [m.amount, m.exact, m.symbol])).toEqual([[1000, true, 'X'], [400, true, undefined], [2000, false, 'Y']]);
  expect(invested(moves, null, ...ALL)).toMatchObject({ total: 4400, estimated: true });
  expect(fidelityFlows(SHARES_HISTORY, ['A'], rows, closeOf)).toEqual(moves.map((m) => ({ date: m.date, net: m.amount })));
});

test('a later split is undone by its ratio; without a ratio the row is estimated', () => {
  // 10 shares came in, later 10 more were given (2 for 1): the adjusted close 100 was 200 on the transfer day
  expect(moneyMoves(SHARES_HISTORY, ['A'], [shares('2026-03-02', 10), split('2026-03-20', 10)], closeOf)[1]).toMatchObject({ amount: 2000, price: 200, qty: 10, exact: true });
  // a split before the transfer changes nothing
  expect(sharePrices([split('2026-02-01', 10)], closeOf)(shares('2026-03-02', 10))?.amount).toBe(1000);
  // shares taken away, or a split of nothing held: no ratio
  expect(moneyMoves(SHARES_HISTORY, ['A'], [shares('2026-03-02', 10), split('2026-03-20', -5)], closeOf)[1]).toMatchObject({ amount: 3400, exact: false });
  expect(sharePrices([{ ...split('2026-03-20', 10), account: 'B' }], closeOf)(shares('2026-03-02', 10))).toBeNull();
});

test('a priced transfer after the last daily balance is counted; an unpriced one is listed as not counted', () => {
  const rows = [shares('2026-04-02', 2), shares('2026-04-02', 1, 'Y')];
  expect(moneyMoves(SHARES_HISTORY, ['A'], rows, closeOf).map((m) => m.amount)).toEqual([1000, 200]);
  expect(suspectRows(SHARES_HISTORY, ['A'], rows, closeOf)).toEqual([rows[1]!]);
  expect(suspectRows(SHARES_HISTORY, ['A'], rows)).toEqual(rows);
});

// 100.00 on Mar 2, 101.00 on Mar 4: the day of the close shows in the value
const byDay: CloseOf = (symbol, day) => (symbol !== 'X' ? null : day < '2026-03-04' ? 100.125 : 101);
const flat = [{ date: '2026-02-27', value: 1000 }, { date: '2026-04-01', value: 1000 }];
const PAIR_HISTORY = { A: flat, B: flat };
const inB = (date: string, qty: number): Txn => ({ ...shares(date, qty), account: 'B' });
const moved = (rows: Txn[], accounts = ['A', 'B'], at: CloseOf = byDay) => moneyMoves(PAIR_HISTORY, accounts, rows, at).filter((m) => m.kind === 'shares');

test('a transfer between two accounts takes the earlier day on both sides and nets to 0.00, also seen from one account', () => {
  const rows = [out('2026-03-02', 1), inB('2026-03-04', 1)];
  expect(moved(rows).map((m) => [m.account, m.date, m.amount, m.price])).toEqual([['A', '2026-03-02', -100.13, 100.125], ['B', '2026-03-04', 100.13, 100.125]]);
  expect(invested(moved(rows), null, ...ALL).total).toBe(0);
  expect(moved(rows, ['B']).map((m) => m.amount)).toEqual([100.13]);
  expect(moved(rows, ['A']).map((m) => m.amount)).toEqual([-100.13]);
});

test('two equal transfers of one day pair one to one; an unpaired row keeps its own day', () => {
  const rows = [out('2026-03-02', 1), out('2026-03-02', 1), inB('2026-03-04', 1), inB('2026-03-04', 1), inB('2026-03-04', 1)];
  expect(moved(rows).map((m) => m.amount)).toEqual([-100.13, -100.13, 100.13, 100.13, 101]);
  // more than 3 days apart, or in the same account: no pair
  expect(moved([out('2026-03-02', 1), inB('2026-03-06', 1)]).map((m) => m.amount)).toEqual([-100.13, 101]);
});

test('a pair with no close on its day is estimated on both sides', () => {
  const rows = [out('2026-03-02', 1), inB('2026-03-04', 1)];
  expect(moved(rows, ['A', 'B'], (_, day) => (day === '2026-03-02' ? null : 101)).map((m) => [m.account, m.exact])).toEqual([['A', false], ['B', false]]);
});
