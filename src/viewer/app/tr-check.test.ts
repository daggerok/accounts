/// <reference types="bun" />
/// <reference lib="esnext" />
// The TR check (plan personal-perf-columns section 10, tests T19 to T21 of its section 11). Made-up rows only: tickers
// DEMO, DEMB, DEMC, a bill with the made-up cusip C0000BILL, accounts A and B, the core fund SPAXX
import { expect, test } from 'bun:test';
import type { Account, Position } from '../../shared/model';
import type { Txn } from '../../shared/transactions';
import type { History } from '../../shared/history';
import type { Performance, PerfFlow } from '../../shared/performance';
import { trIndex, withTr, type CloseOn } from './total-return';
import { basisCheck, trBridge, trCheck, trFlows, showTrCheck, trShown, trOffAccounts, withTrOff, type TrCheckSpan } from './tr-check';

const today = '2026-12-14';
const tx = (p: Partial<Txn>): Txn => ({ account: 'A', date: '', mnemonic: '', cat: '', sub: '', dir: '', symbol: 'DEMO', qty: 0, net: 0, desc: '', cancelled: false, ...p });
const buy = (date: string, qty: number, net: number, symbol = 'DEMO', account = 'A'): Txn => tx({ account, symbol, date, cat: 'TR', sub: 'BY', mnemonic: 'BOT', qty, net });
const sell = (date: string, qty: number, net: number, symbol = 'DEMO', account = 'A'): Txn => tx({ account, symbol, date, cat: 'TR', sub: 'SL', mnemonic: 'SLD', qty, net });
const div = (date: string, net: number, symbol = 'DEMO', account = 'A'): Txn => tx({ account, symbol, date, cat: 'DV', sub: 'VP', mnemonic: 'DIV', net });
const dep = (date: string, net: number, account = 'A'): Txn => tx({ account, symbol: '', date, cat: 'X2', sub: 'DP', mnemonic: 'EFT', net });
const xin = (date: string, qty: number, account = 'A'): Txn => tx({ account, date, cat: 'ZZ', sub: 'BY', mnemonic: 'TFR', qty });
const xout = (date: string, qty: number, account = 'A'): Txn => tx({ account, date, cat: 'ZZ', sub: 'SL', mnemonic: 'TFR', qty });
const acct = (number: string, balance: number): Account => ({ number, name: `DEMO ${number}`, group: 'Investment', balance, asOf: '' });
const pos = (symbol: string, quantity: number, currentValue: number, more: Partial<Position> = {}, account = 'A'): Position => ({ account, kind: 'position', symbol, description: symbol, quantity, currentValue, fields: {}, ...more });
const life = (begin: number, deposits: number, withdrawals: number, gain: number): PerfFlow => ({ start: '2026-01-02', end: today, begin, endBalance: 0, deposits, withdrawals, dividends: 0, interest: 0, fees: 0, market: 0, gain });
const perfOf = (by: Record<string, PerfFlow>): Performance => ({ asOf: today, accounts: Object.fromEntries(Object.keys(by).map((n) => [n, { LIFE: by[n]! }])) });
const closesOn = (by: Record<string, Record<string, number>>): CloseOn => (s, d) => by[s]?.[d] ?? null;
const core = new Set(['SPAXX']);

// T19 (example G): DEMO of T4 (value 1100), DEMB held (value 180), DEMC closed, core interest 8, deposits 5000, balance 5200
const T19 = [
  dep('2026-01-02', 5000),
  buy('2026-02-02', 10, -500, 'DEMC'),
  buy('2026-04-14', 10, -1000),
  buy('2026-05-04', 2, -200, 'DEMB'),
  sell('2026-05-04', -10, 600, 'DEMC'),
  div('2026-06-30', 8, 'SPAXX'),
  div('2026-09-15', 12),
];
const T19_POS = [pos('DEMO', 10, 1100, { costBasisTotal: 1000 }), pos('DEMB', 2, 180), { ...pos('SPAXX', 3920, 3920), kind: 'core' as const }];
const T19_HISTORY: History = { A: [{ date: '2026-01-02', value: 0 }] };
const check = (rows: Txn[], balance: number, o: { positions?: Position[]; history?: History; span?: TrCheckSpan; closes?: Record<string, Record<string, number>>; perf?: Performance } = {}) =>
  trCheck({ account: acct('A', balance), positions: o.positions ?? T19_POS, index: trIndex(rows), rows, history: o.history ?? T19_HISTORY, perf: o.perf ?? perfOf({ A: life(0, 5000, 0, 200) }), core, span: o.span ?? 'All', today, closeOn: closesOn(o.closes ?? {}) });

test('T19 (example G): the tickers and the cash add up to the account result; a row of no ticker puts it off', () => {
  const r = check(T19, 5200);
  expect([r.ours, r.held, r.closed, r.cash, r.reference, r.diff, r.flowsDiff, r.state]).toEqual([200, 92, 100, 8, 200, 0, 0, 'ok']);
  expect(r.closedList).toEqual([{ symbol: 'DEMC', usd: 100 }]);
  const off = check(T19.concat([tx({ symbol: '', date: '2026-10-01', cat: 'IA', sub: 'XX', mnemonic: 'ADJ', net: 35 })]), 5200);
  expect([off.ours, off.diff, off.state]).toEqual([235, 35, 'off']);
  expect(trOffAccounts([r, off])).toEqual(new Set(['A']));
});

test('T19, a span with a base day: the start at the close of the base day; no close makes it incomplete', () => {
  const history: History = { A: [{ date: '2026-01-02', value: 0 }, { date: '2026-11-13', value: 5190 }] };
  const r = check(T19, 5200, { history, span: '1M', closes: { DEMO: { '2026-11-13': 108 }, DEMB: { '2026-11-13': 95 } } });
  expect([r.from, r.held, r.closed, r.cash, r.ours, r.reference, r.diff, r.flowsDiff, r.state]).toEqual(['2026-11-13', 10, 0, 0, 10, 10, 0, null, 'ok']);
  const short = check(T19, 5200, { history, span: '1M', closes: { DEMO: { '2026-11-13': 108 } } });
  expect([short.state, short.ours, short.diff, short.missing, short.missingWhy]).toEqual(['incomplete', null, null, ['DEMB'], { DEMB: 'noClose' }]);
  // a history shorter than a year span: skipped
  expect(check(T19, 5200, { span: '1Y' }).state).toBe('skipped');
});

test('T20 (examples H and I): the bridge from Total G/L to Total return; the cost basis check', () => {
  const H = [
    dep('2026-01-02', 2000),
    buy('2026-02-02', 20, -2000), sell('2026-05-04', -10, 1500), div('2026-06-15', 30),
    buy('2026-02-03', 5, -500, 'DEMB'), sell('2026-03-03', -5, 600, 'DEMB'),
  ];
  const a = trBridge({ account: acct('A', 2530), positions: [pos('DEMO', 10, 900, { costBasisTotal: 1000, totalGl: -100 })], index: trIndex(H), rows: H, perf: perfOf({ A: life(0, 2000, 0, 530) }), core, closeOn: closesOn({}) });
  expect(a).toEqual({ totalReturn: 530, totalGl: -100, realizedClosed: 100, realizedHeld: 500, income: 30, cash: 0, moved: 0, movedFidelity: 0, setAside: [], unexplained: 0 });
  const I = [xin('2026-06-02', 10, 'B')];
  const bridgeB = (closes: Record<string, Record<string, number>>) => trBridge({ account: acct('B', 1300), positions: [pos('DEMO', 10, 1300, { costBasisTotal: 1000, totalGl: 300 }, 'B')], index: trIndex(I), rows: I, perf: perfOf({ B: life(0, 1200, 0, 100) }), core, closeOn: closesOn(closes) });
  expect(bridgeB({ DEMO: { '2026-06-02': 120 } })).toEqual({ totalReturn: 100, totalGl: 300, realizedClosed: 0, realizedHeld: 1000, income: 0, cash: 0, moved: -1200, movedFidelity: -1200, setAside: [], unexplained: 0 });
  const blind = bridgeB({});
  expect([blind.moved, blind.setAside, blind.unexplained]).toEqual([null, ['DEMO'], 0]);
  // the DRIP holding of T5: bought 1000, reinvested 12
  const drip = [buy('2026-04-14', 10, -1000), div('2026-09-15', 12), tx({ date: '2026-09-15', cat: 'DV', sub: 'RN', mnemonic: 'RIN', qty: 0.1, net: -12 })];
  const held = (costBasisTotal: number) => withTr([pos('DEMO', 10.1, 1212, { costBasisTotal })], trIndex(drip), () => new Set(['A']), ['All'], today, () => null);
  expect(basisCheck(held(1012))).toEqual({ matched: 1, matchedBuysOnly: 0, other: [] });
  expect(basisCheck(held(1000))).toEqual({ matched: 0, matchedBuysOnly: 1, other: [] });
  expect(basisCheck(held(990))).toEqual({ matched: 0, matchedBuysOnly: 0, other: [{ symbol: 'DEMO', diff: -22 }] });
});

test('T21: a security with no ticker but a cusip counts as its own book; one with neither is unknown; the first daily value changes nothing', () => {
  const bill = (p: Partial<Txn>): Txn => tx({ symbol: '', cusip: 'C0000BILL', cat: 'IA', mnemonic: 'BUY', ...p });
  const billBuy = bill({ sub: 'BY', date: '2026-03-03', qty: 1000, net: -990 });
  const billSell = bill({ sub: 'SL', mnemonic: 'SEL', date: '2026-06-03', qty: -1000, net: 1000 });
  const first = check(T19.concat([billBuy, billSell]), 5210);
  expect([first.ours, first.held, first.closed, first.cash, first.reference, first.diff, first.unknown, first.state]).toEqual([210, 92, 110, 8, 210, 0, 0, 'ok']);
  const second = check(T19.concat([billBuy]), 5205, { positions: T19_POS.concat([pos('C0000BILL', 1000, 995, { cusip: 'C0000BILL' })]) });
  expect([second.ours, second.held, second.closed, second.reference, second.diff, second.unknown, second.state]).toEqual([205, 97, 100, 205, 0, 0, 'ok']);
  const third = check(T19.concat([{ ...billBuy, cusip: undefined }, { ...billSell, cusip: undefined }]), 5210);
  expect([third.unknown, third.state]).toEqual([2, 'incomplete']);
  const fourth = check(T19, 5200, { history: { A: [{ date: '2026-02-02', value: 5000 }] } });
  expect([fourth.ours, fourth.reference, fourth.diff, fourth.state]).toEqual([200, 200, 0, 'ok']);
});

test('trFlows: money moves and share moves at the close of the move day, the earlier day of a pair in another account', () => {
  const rows = [dep('2026-01-02', 1000), buy('2026-03-02', 10, -1000), xout('2026-06-01', -10), xin('2026-06-02', 10, 'B')];
  const on = closesOn({ DEMO: { '2026-06-01': 120, '2026-06-02': 121 } });
  expect(trFlows(rows, 'A', on)).toEqual([{ date: '2026-01-02', net: 1000 }, { date: '2026-06-01', net: -1200 }]);
  expect(trFlows(rows, 'B', on)).toEqual([{ date: '2026-06-02', net: 1200 }]);
  // no close: the move is left out
  expect(trFlows(rows, 'B', closesOn({}))).toEqual([]);
});

test('withTrOff: an account\'s difference on its positions, a merged line takes the biggest of its accounts', () => {
  const off = new Map([['A', -35], ['B', 50]]);
  const [a, b, c, cash] = withTrOff([pos('DEMO', 1, 1), { ...pos('DEMO', 1, 1, {}, 'C'), accounts: ['A', 'B', 'C'] }, pos('DEMO', 1, 1, {}, 'C'), { ...pos('SPAXX', 1, 1), kind: 'core' as const }], off);
  expect([a!.trOff, b!.trOff, c!.trOff, cash!.trOff]).toEqual([-35, 50, undefined, undefined]);
});

test('an off cell is never a red zero: when only the share moves are off the cell shows their difference', () => {
  expect(trShown({ diff: 0, flowsDiff: -400.02, movesOff: true })).toEqual({ v: -400.02, moves: true });
  expect(trShown({ diff: 12.5, flowsDiff: -400.02, movesOff: true })).toEqual({ v: 12.5, moves: false });
  expect(trShown({ diff: 0, flowsDiff: 3, movesOff: false })).toEqual({ v: 0, moves: false });
  expect(trShown({ diff: null, flowsDiff: null, movesOff: false })).toEqual({ v: null, moves: false });
  const r = check(T19, 5200);
  expect(r.movesOff).toBe(false);
});

test('the TR check card is hidden by default and shown only when the setting is on', async () => {
  const { DEFAULT_PREFS } = await import('./prefs');
  expect(DEFAULT_PREFS.trCheck).toBe(false);
  expect(showTrCheck(DEFAULT_PREFS.trCheck, false)).toBe(false);
  expect(showTrCheck(true, false)).toBe(true);
  expect(showTrCheck(true, true)).toBe(false);
});
