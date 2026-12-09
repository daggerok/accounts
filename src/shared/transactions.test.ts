/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { TRANSACTIONS_ANSWERS } from './fixtures/recorded';
import { checkTransactions } from './contract';
import { incomeReceived, isIncome, isPaidIn, monthWindows, payKind, nyDate, nyEpoch, parseTransactions, parseTxnStore, replaceWindow, splitWindow, txnRequest, type Txn } from './transactions';

// made-up rows in the shape of the answer seen on 2026-11-24
const row = (o: { day: number; mnemonic: string; cat?: string; dir?: string; symbol?: string; qty?: string; net: number; cancelled?: boolean }) => ({
  acctNum: 'X1', date: o.day, dateDetail: { tradedDate: o.day, postedDate: o.day },
  catDetail: { txnCatCode: o.cat ?? '', txnSubCatCode: '' }, brokerageDetail: { isCancelled: o.cancelled ?? false, additionalDetail: { mnemonic: o.mnemonic, depositWithdrawalCode: o.dir ?? '' } },
  securityDetail: { symbol: o.symbol ?? 'AAAA' }, quantity: o.qty ?? '0', amtDetail: { net: o.net }, description: `${o.mnemonic} row`,
});
const NOV24 = 1795496400; // 2026-11-24 00:00 New York

test('New York days and epochs', () => {
  expect(nyDate(NOV24)).toBe('2026-11-24');
  expect(nyEpoch('2026-11-24')).toBe(NOV24);
  expect(nyDate(nyEpoch('2026-07-04'))).toBe('2026-07-04'); // summer time
  // exact midnight, never 01:00 in summer: 04:00Z in EDT, 05:00Z in EST, across both clock changes
  expect(nyEpoch('2026-07-01')).toBe(Date.parse('2026-07-01T04:00:00Z') / 1000);
  expect(nyEpoch('2026-12-01')).toBe(Date.parse('2026-12-01T05:00:00Z') / 1000);
  expect(nyEpoch('2026-03-08')).toBe(Date.parse('2026-03-08T05:00:00Z') / 1000); // the day summer time starts: midnight is still EST
  expect(nyEpoch('2026-11-01')).toBe(Date.parse('2026-11-01T04:00:00Z') / 1000); // the day it ends: midnight is still EDT
});

test('parse keeps the fields the app uses and refuses a changed answer', () => {
  const [t] = parseTransactions({ data: { transactions: [row({ day: NOV24, mnemonic: 'DIV', cat: 'DV', dir: 'D', net: 0.16 })] } }, 'X1');
  expect(t).toEqual({ account: 'X1', date: '2026-11-24', mnemonic: 'DIV', cat: 'DV', sub: '', dir: 'D', symbol: 'AAAA', qty: 0, net: 0.16, desc: 'DIV row', cancelled: false });
  expect(() => parseTransactions({ data: {} }, 'X1')).toThrow('no data.transactions');
});

test('month windows never share a day; a window splits in halves down to one day', () => {
  expect(monthWindows('2026-01-15', '2026-03-10')).toEqual([['2026-01-15', '2026-01-31'], ['2026-02-01', '2026-02-28'], ['2026-03-01', '2026-03-10']]);
  expect(splitWindow(['2026-02-01', '2026-02-28'])).toEqual([['2026-02-01', '2026-02-14'], ['2026-02-15', '2026-02-28']]);
  expect(splitWindow(['2026-02-01', '2026-02-02'])).toEqual([['2026-02-01', '2026-02-01'], ['2026-02-02', '2026-02-02']]);
  expect(splitWindow(['2026-02-01', '2026-02-01'])).toBeNull();
});

test('a fresh read replaces only that account and window', () => {
  const t = (account: string, date: string, net: number): Txn => ({ account, date, mnemonic: 'DIV', cat: 'DV', sub: '', dir: 'D', symbol: 'A', qty: 0, net, desc: '', cancelled: false });
  const rows = [t('X1', '2026-11-01', 1), t('X1', '2026-11-20', 2), t('X2', '2026-11-20', 3)];
  const next = replaceWindow(rows, 'X1', '2026-11-15', '2026-11-24', [t('X1', '2026-11-21', 5)]);
  expect(next.map((r) => `${r.account}:${r.date}:${r.net}`)).toEqual(['X1:2026-11-01:1', 'X2:2026-11-20:3', 'X1:2026-11-21:5']);
});

test('a row dated before the window that the read brings again is kept once, not once more each read (owner 2026-12-07)', () => {
  const t = (account: string, date: string, net: number): Txn => ({ account, date, mnemonic: 'FRN', cat: 'ZZ', sub: 'TX', dir: 'W', symbol: 'A', qty: 0, net, desc: 'FOREIGN TAX PAID', cancelled: false });
  const tax = t('X1', '2026-11-12', -0.1);
  // four stored copies of a tax dated before the window, another account's same row, an older row of the account
  let rows = [t('X1', '2026-11-01', -0.2), tax, tax, tax, tax, t('X2', '2026-11-12', -0.1)];
  rows = replaceWindow(rows, 'X1', '2026-11-15', '2026-11-24', [tax, t('X1', '2026-11-16', -0.3)]);
  rows = replaceWindow(rows, 'X1', '2026-11-15', '2026-11-24', [tax, t('X1', '2026-11-16', -0.3)]);
  expect(rows.map((r) => `${r.account}:${r.date}:${r.net}`)).toEqual(['X1:2026-11-01:-0.2', 'X1:2026-11-12:-0.1', 'X2:2026-11-12:-0.1', 'X1:2026-11-16:-0.3']);
  // two rows alike in one answer are both Fidelity's: both stay
  expect(replaceWindow([tax], 'X1', '2026-11-15', '2026-11-24', [tax, tax]).length).toBe(2);
});

test('income received: dividends and interest paid in, in the accounts and days asked', () => {
  const rows = parseTransactions({ data: { transactions: [
    row({ day: NOV24, mnemonic: 'DIV', cat: 'DV', dir: 'D', net: 1.5 }),
    row({ day: NOV24, mnemonic: 'RIN', cat: 'DV', dir: 'W', net: -1.5, qty: '0.01' }), // the reinvest buy is not income
    row({ day: NOV24, mnemonic: 'DIV', cat: 'DV', dir: 'D', net: 9, cancelled: true }),
    row({ day: NOV24 - 30 * 86400, mnemonic: 'DIV', cat: 'DV', dir: 'D', net: 2 }),
    row({ day: NOV24, mnemonic: 'TFR', cat: 'ZZ', dir: 'D', net: 100 }),
  ] } }, 'X1');
  expect(incomeReceived(rows, new Set(['X1']), '2026-11-01', '2026-11-30')).toBe(1.5);
  expect(incomeReceived(rows, new Set(['X1']), '2026-01-01', '2026-12-31')).toBe(3.5);
  expect(incomeReceived(rows, new Set(['X2']), '2026-01-01', '2026-12-31')).toBe(0);
  expect(incomeReceived(rows, new Set(['X1']), '2026-01-01', '2026-12-31', (r) => r.symbol === 'BBBB')).toBe(0);
});

test('request body: base64 name, window as New York epochs', () => {
  const b = txnRequest({ number: 'X1', name: 'Ünï' }, '2026-11-01', '2026-11-24') as { filter: { accounts: Array<{ acctName: string }>; searchCriteriaDetail: { txnFromDate: number; txnToDate: number } } };
  expect(new TextDecoder().decode(Uint8Array.from(atob(b.filter.accounts[0]!.acctName), (c) => c.charCodeAt(0)))).toBe('Ünï');
  expect(b.filter.searchCriteriaDetail.txnToDate).toBe(NOV24);
});

test('store parse', () => {
  expect(parseTxnStore('{"version":1,"at":"x","synced":{},"rows":[]}')).not.toBeNull();
  expect(parseTxnStore('nope')).toBeNull();
  expect(parseTxnStore({ version: 2, rows: [], synced: {} })).toBeNull();
});

test('a buy keeps the price Fidelity gives; a payment has none', () => {
  const buy = { ...row({ day: NOV24, mnemonic: 'RIN', cat: 'DV', dir: 'W', net: -0.06, qty: '0.001' }) } as Record<string, unknown>;
  buy.amtDetail = { net: -0.06, price: 92.34 };
  const [t1, t2] = parseTransactions({ data: { transactions: [buy, row({ day: NOV24, mnemonic: 'DIV', cat: 'DV', dir: 'D', net: 0.06 })] } }, 'X1');
  expect(t1!.price).toBe(92.34);
  expect('price' in t2!).toBe(false);
});

test('a row keeps the CUSIP of its security when Fidelity gives one', () => {
  const paid = { ...row({ day: NOV24, mnemonic: 'DIV', cat: 'DV', dir: 'D', net: 0.06 }) } as Record<string, unknown>;
  paid.securityDetail = { ...(paid.securityDetail as object), cusip: 'C0000AAA1' };
  const [t1, t2] = parseTransactions({ data: { transactions: [paid, row({ day: NOV24, mnemonic: 'DIV', cat: 'DV', dir: 'D', net: 0.06 })] } }, 'X1');
  expect(t1!.cusip).toBe('C0000AAA1');
  expect('cusip' in t2!).toBe(false);
});

test('a payment, paid or pending, is dated by the day it posts, its "as of" day kept; any other row by the day it was traded', () => {
  const pending = { ...row({ day: NOV24, mnemonic: 'FRN', cat: 'DV', dir: 'D', net: 0 }) } as Record<string, unknown>;
  pending.description = 'DIV OF $0.08 PENDING REINVESTMENT as of 2026-11-24 DEMO CO (AAAA) (Cash)';
  pending.dateDetail = { tradedDate: NOV24, postedDate: NOV24 + 3 * 86400 };
  const paid = { ...row({ day: NOV24, mnemonic: 'DIV', cat: 'DV', dir: 'D', net: 0.08 }) } as Record<string, unknown>;
  paid.dateDetail = { tradedDate: NOV24, postedDate: NOV24 + 3 * 86400 };
  const bought = { ...row({ day: NOV24, mnemonic: 'BOT', cat: 'TR', dir: 'W', net: -10 }) } as Record<string, unknown>;
  bought.dateDetail = { tradedDate: NOV24, postedDate: NOV24 + 86400 };
  const same = { ...row({ day: NOV24, mnemonic: 'DIV', cat: 'DV', dir: 'D', net: 0.16 }) } as Record<string, unknown>;
  const [a, b, c, d] = parseTransactions({ data: { transactions: [pending, paid, bought, same] } }, 'X1');
  expect([a!.date, a!.traded]).toEqual(['2026-11-27', '2026-11-24']);
  expect([b!.date, b!.traded]).toEqual(['2026-11-27', '2026-11-24']); // Fidelity lists it on Nov-27, "as of 2026-11-24"
  expect([c!.date, 'traded' in c!]).toEqual(['2026-11-24', false]); // a trade by its trade day
  expect([d!.date, 'traded' in d!]).toEqual(['2026-11-24', false]); // posted the day it was paid: no second day
});

test('a same-day copy of a posted row is dropped, as on Fidelity\'s page (owner 2026-12-05: every Dec-04 row twice)', () => {
  const copy = (r: Record<string, unknown>) => {
    const c = JSON.parse(JSON.stringify(r)) as Record<string, unknown> & { brokerageDetail: { additionalDetail: Record<string, unknown> } };
    c.brokerageDetail.additionalDetail.isIntraday = true;
    c.txnNum = 'other';
    return c;
  };
  const paid = row({ day: NOV24, mnemonic: 'DIV', cat: 'DV', dir: 'D', net: 0.08 });
  const bought = row({ day: NOV24, mnemonic: 'BOT', cat: 'TR', dir: 'W', net: -10 });
  const twinA = row({ day: NOV24, mnemonic: 'RIN', cat: 'DV', dir: 'W', net: -0.05 });
  const pendingOnly = copy(row({ day: NOV24, mnemonic: 'FRN', cat: 'DV', dir: 'D', net: 0.02, symbol: 'BBBB' }));
  // two real rows alike (both posted) and one same-day copy of them: both real rows stay, the copy goes
  const rows = parseTransactions({ data: { transactions: [paid, copy(paid), bought, copy(bought), twinA, { ...twinA }, copy(twinA), pendingOnly] } }, 'X1');
  expect(rows.map((r) => r.mnemonic)).toEqual(['DIV', 'BOT', 'RIN', 'RIN', 'FRN']);
  // the copy first in the answer, the posted row after it: still one row
  expect(parseTransactions({ data: { transactions: [copy(paid), paid] } }, 'X1').length).toBe(1);
  // a same-day row with no posted twin (not closed yet) stays, each of them
  expect(parseTransactions({ data: { transactions: [copy(bought), copy(bought)] } }, 'X1').length).toBe(2);
});

test('a capital gain distribution and a return of capital are paid in, but not dividends (FIN6)', () => {
  expect(payKind('DIVIDEND RECEIVED AAA DEMO FUND (AAA) (Cash)')).toBe('dividend');
  expect(payKind('LONG-TERM CAP GAIN AAA DEMO FUND (AAA) (Cash)')).toBe('capgain');
  expect(payKind('SHORT-TERM CAP GAIN AAA DEMO FUND (AAA) (Cash)')).toBe('capgain');
  expect(payKind('RETURN OF CAPITAL AAA DEMO FUND (AAA) (Cash)')).toBe('roc');
  expect(payKind('INTEREST EARNED DEMO MONEY MARKET (Cash)')).toBe('dividend');
  // a name that only holds the words further on is still a dividend
  expect(payKind('DIVIDEND RECEIVED DEMO CAPITAL GAINS FUND (CGF) (Cash)')).toBe('dividend');
  // made-up: 40 of dividend, 120 of a capital gain, 50 returned of capital
  const base: Txn = { account: 'T1', date: '2026-12-01', mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'AAA', qty: 0, net: 40, desc: 'DIVIDEND RECEIVED AAA DEMO FUND (AAA) (Cash)', cancelled: false };
  const rows: Txn[] = [base, { ...base, date: '2026-12-18', net: 120, desc: 'LONG-TERM CAP GAIN AAA DEMO FUND (AAA) (Cash)' }, { ...base, date: '2026-12-29', net: 50, desc: 'RETURN OF CAPITAL AAA DEMO FUND (AAA) (Cash)' }];
  expect(rows.map(isPaidIn)).toEqual([true, true, true]);
  expect(rows.map(isIncome)).toEqual([true, false, false]);
  expect(incomeReceived(rows, new Set(['T1']), '2026-12-01', '2026-12-31')).toBe(40);
});

// review FT13: the parser on a recorded answer (made-up values)
test('a recorded month: the intraday copy dropped, payments by their posted day, the fee by its trade day, the cancelled buy kept and marked', () => {
  const rows = parseTransactions(TRANSACTIONS_ANSWERS.window, 'X10000001');
  expect(rows.map((r) => [r.date, r.mnemonic, r.symbol, r.net, r.cancelled])).toEqual([
    ['2026-11-27', 'DIV', 'AAAA', 1.25, false],
    ['2026-12-02', 'FRN', 'BBBB', 0, false],
    ['2026-10-30', 'FEE', 'AAAA', -0.35, false],
    ['2026-11-18', 'BOT', 'BBBB', -160, false],
    ['2026-11-17', 'BOT', 'BBBB', -79.5, true],
  ]);
  expect(rows[0]).toMatchObject({ traded: '2026-11-24', cusip: '111111111' });
  expect(rows[3]!.price).toBe(80);
  expect(checkTransactions(TRANSACTIONS_ANSWERS.window)).toEqual([]);
  expect(parseTransactions(TRANSACTIONS_ANSWERS.empty, 'X10000001')).toEqual([]);
});
