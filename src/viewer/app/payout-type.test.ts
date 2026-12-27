/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { DividendHistory, DividendRow } from '../../shared/dividend-history';
import type { Position } from '../../shared/model';
import type { Txn } from '../../shared/transactions';
import { ALL, UNKNOWN_CHOICE, byPayout, calendarPayments, exDates, frequencyChoices, typeChoices } from './dividend-calendar';
import { futureByMonth } from './div-analytics';
import { comingPays, payoutTypes } from './payout-type';

const pos = (symbol: string, extra: Partial<Position>): Position => ({ account: 'X00001111', kind: 'position', symbol, description: `Demo ${symbol}`, fields: {}, ...extra });
const tx = (p: Partial<Txn>): Txn => ({ account: 'X00001111', date: '2026-12-04', mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'DEMO', qty: 0, net: 10, desc: 'DIVIDEND RECEIVED', cancelled: false, ...p });
const row = (payDate: string, amount: number, type = 'Regular', exDate = ''): DividendRow => ({ exDate, payDate, amount, type });
const types = (rows: Txn[], ps: Position[], h: DividendHistory): string[] => { const m = payoutTypes(rows, ps, h); return rows.map((t) => m.get(t) ?? '-'); };
const both: DividendHistory = { DEMO: [row('2026-12-04', 20, 'Special', '2026-11-20'), row('2026-12-04', 1, 'Regular', '2026-11-20')] };

test('a payment takes the type of its pay date, also when it posted days later; no such day: unknown', () => {
  const h = { DEMO: [row('2026-12-04', 20, 'Special'), row('2026-11-13', 1)] };
  expect(types([tx({ net: 200 }), tx({ date: '2026-11-16' }), tx({ date: '2026-11-19', traded: '2026-11-13' }), tx({ date: '2026-10-01' }), tx({ symbol: 'NONE' })], [], h)).toEqual(['Special', 'Regular', 'Regular', '', '-']);
});

test('two types on one day: told apart by the amount per share times the shares of the ex date', () => {
  const held = [pos('DEMO', { quantity: 15 })];
  const bought = tx({ date: '2026-12-01', cat: 'TR', dir: 'W', mnemonic: 'BOT', qty: 5, net: -500 }); // after the ex date: 10 shares were paid
  expect(types([tx({ net: 10 }), tx({ net: 200 }), bought], held, both).slice(0, 2)).toEqual(['Regular', 'Special']);
  expect(types([tx({ net: 200 }), bought], held, both)[0]).toBe('Special');
  // sold in full since: the shares come back from the sale
  expect(types([tx({ net: 10 }), tx({ date: '2026-12-10', cat: 'TR', mnemonic: 'SLD', qty: -10, net: 900 })], [], both)[0]).toBe('Regular');
});

test('the shares are not known: a pair from the same shares is told by its size, a lone payment stays unknown', () => {
  expect(types([tx({ net: 7 }), tx({ net: 140 })], [], both)).toEqual(['Regular', 'Special']);
  expect(types([tx({ net: 7 }), tx({ net: 90 })], [], both)).toEqual(['', '']);
  expect(types([tx({ net: 7 })], [], both)).toEqual(['']);
});

test('each account counts its own shares; one dividend paid in two parts keeps its type, an extra payment does not', () => {
  const ps = [pos('DEMO', { quantity: 10 }), pos('DEMO', { quantity: 3, account: 'X00002222' })];
  expect(types([tx({ net: 10 }), tx({ net: 60, account: 'X00002222' })], ps, both)).toEqual(['Regular', 'Special']);
  const one = { DEMO: [row('2026-12-04', 1)] };
  expect(types([tx({ net: 4 }), tx({ net: 6 })], ps, one)).toEqual(['Regular', 'Regular']);
  expect(types([tx({ net: 10 }), tx({ net: 55 })], ps, one)).toEqual(['Regular', '']);
});

test('a special dividend is paid once: the estimates step from the last regular one, its day and its amount', () => {
  const p = pos('DEMO', { quantity: 10, dividendAmount: 30, payDate: '2027-01-04', paymentFrequency: 'Quarterly' });
  const h = { DEMO: [row('2027-01-04', 30, 'Special'), row('2026-11-13', 1.5), row('2026-08-14', 1.4)] };
  expect(comingPays(p, h, '2026-12-21', '2027-06-30')).toEqual([
    { date: '2027-01-04', per: 30, declared: true, type: 'Special' },
    { date: '2027-02-13', per: 1.5, declared: false, type: 'Regular' },
    { date: '2027-05-13', per: 1.5, declared: false, type: 'Regular' },
  ]);
  // without the type data the special was stepped: 30 a share every quarter
  expect(comingPays(p, {}, '2026-12-21', '2027-06-30').map((c) => c.per)).toEqual([30, 30]);
  const cal = calendarPayments([p], [], new Set(['X00001111']), '2026-12-21', '2026-12-01', '2027-06-30', h);
  expect(cal.map((c) => [c.usd, c.status, c.type])).toEqual([[300, 'declared', 'Special'], [15, 'estimated', 'Regular'], [15, 'estimated', 'Regular']]);
  expect(futureByMonth([p], '2026-12-21', h).total).toBe(300 + 4 * 15);
});

test('the special is already paid, or was the only dividend; a declared regular one is declared', () => {
  const paid = pos('DEMO', { dividendAmount: 30, payDate: '2026-12-04', paymentFrequency: 'Quarterly' });
  expect(comingPays(paid, { DEMO: [row('2027-01-08', 1.5), row('2026-12-04', 30, 'Special')] }, '2026-12-21', '2027-04-30')).toEqual([
    { date: '2027-01-08', per: 1.5, declared: true, type: 'Regular' }, { date: '2027-04-08', per: 1.5, declared: false, type: 'Regular' },
  ]);
  expect(comingPays(paid, { DEMO: [row('2026-12-04', 30, 'Special')] }, '2026-12-21', '2027-12-21')).toEqual([]);
});

test('both types on the pay date: the amount of the position says which one it is; a regular payer steps as before', () => {
  const p = pos('DEMO', { dividendAmount: 1, payDate: '2027-01-04', paymentFrequency: 'Quarterly' });
  const day = [row('2027-01-04', 30, 'Special'), row('2027-01-04', 1)];
  const steps = [{ date: '2027-01-04', per: 1, declared: true, type: 'Regular' }, { date: '2027-04-04', per: 1, declared: false, type: 'Regular' }];
  expect(comingPays(p, { DEMO: day }, '2026-12-21', '2027-05-01')).toEqual(steps);
  expect(comingPays({ ...p, dividendAmount: 30 }, { DEMO: day }, '2026-12-21', '2027-05-01').map((c) => [c.date, c.per, c.type])).toEqual([['2027-01-04', 30, 'Special'], ['2027-01-04', 1, 'Regular'], ['2027-04-04', 1, 'Regular']]);
  // the declared payment is not in the history yet: its type is unknown, the later ones are regular by the frequency only
  expect(comingPays(p, {}, '2026-12-21', '2027-05-01').map((c) => c.type)).toEqual(['', 'Regular']);
});

test('the filters: a day with both types is two payments, the choices, the ex dates', () => {
  const ps = [pos('DEMO', { quantity: 10, paymentFrequency: 'Quarterly', exDate: '2026-11-20' })];
  const all = calendarPayments(ps, [tx({ net: 10 }), tx({ net: 200 }), tx({ symbol: 'SOLD', net: 5 })], new Set(['X00001111']), '2026-12-21', '2026-12-01', '2026-12-31', both);
  expect(all.map((p) => [p.symbol, p.usd, p.type, p.frequency])).toEqual([['DEMO', 10, 'Regular', 'Quarterly'], ['DEMO', 200, 'Special', 'Quarterly'], ['SOLD', 5, '', '']]);
  expect(byPayout(all, 'Special', ALL).map((p) => p.usd)).toEqual([200]);
  expect(byPayout(all, ALL, UNKNOWN_CHOICE).map((p) => p.symbol)).toEqual(['SOLD']);
  expect(byPayout(all, 'Regular', 'Monthly')).toEqual([]);
  expect(typeChoices(all)).toEqual([ALL, 'Regular', 'Special', UNKNOWN_CHOICE]);
  expect(typeChoices([{ type: 'Liquidating' }])).toEqual([ALL, 'Regular', 'Special', 'Liquidating', UNKNOWN_CHOICE]);
  expect(frequencyChoices([{ frequency: 'Annually' }, { frequency: 'Weekly' }], 'Monthly')).toEqual([ALL, 'Weekly', 'Monthly', 'Annually', UNKNOWN_CHOICE]);
  expect(exDates(ps, '2026-11-01', '2026-12-31', both)[0]!.type).toBe('');
  expect(exDates(ps, '2026-11-01', '2026-12-31', { DEMO: [both.DEMO![0]!] })[0]!.type).toBe('Special');
});
