/// <reference types="bun" />
/// <reference lib="esnext" />
// Every name and number here is made up
import { expect, test } from 'bun:test';
import type { Txn } from '../../shared/transactions';
import { ACTIVITY_PAGE, WITHHELD_DAYS, activityPeriods, asActivityPeriod, cashLeft, distYields, earliestDay, securityKinds, inPeriod, nextPage, pairBuys, payLines, payNotes, payParts, payTotals, periodStart, securityName, shownActivityPeriod } from './activity';

const t = (o: Partial<Txn>): Txn => ({ account: 'T1', date: '2026-11-27', mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'AAA', qty: 0, net: 0, desc: '', cancelled: false, ...o });
const paid = (symbol: string, net: number, o: Partial<Txn> = {}): Txn => t({ symbol, net, desc: `DIVIDEND RECEIVED ${symbol} DEMO FUND (${symbol}) (Cash)`, ...o });
const bought = (symbol: string, net: number, qty: number, o: Partial<Txn> = {}): Txn => t({ symbol, net: -net, qty, mnemonic: 'RIN', sub: 'RN', dir: 'W', desc: `REINVESTMENT ${symbol} DEMO FUND (${symbol}) (Cash)`, ...o });
const ALL = new Set(['T1', 'T2']);

test('a dividend and its reinvestment are one line; a dividend too small to reinvest stands alone', () => {
  const lines = payLines([bought('AAA', 13.18, 0.131), paid('AAA', 13.18), paid('BBB', 0.01)], ALL);
  expect(lines).toHaveLength(2);
  const [a, b] = lines;
  expect(a).toMatchObject({ account: 'T1', date: '2026-11-27', symbol: 'AAA', name: 'AAA DEMO FUND', kind: 'dividend', amount: 13.18, drip: { shares: 0.131, usd: 13.18, price: 100.61 } });
  expect(b).toMatchObject({ symbol: 'BBB', amount: 0.01, drip: null });
});

test('lines are per account, day and ticker, the newest first; other accounts and cancelled rows are out', () => {
  const rows = [
    paid('AAA', 1, { date: '2026-11-20' }), bought('AAA', 1, 0.01, { date: '2026-11-20' }),
    paid('AAA', 2, { date: '2026-11-27' }),
    paid('AAA', 3, { account: 'T2' }), bought('AAA', 3, 0.03, { account: 'T2' }),
    paid('AAA', 9, { account: 'T9' }),
    paid('CCC', 5, { cancelled: true }),
    t({ mnemonic: 'BOT', cat: 'TR', sub: '', dir: 'W', symbol: 'AAA', net: -50, qty: 1, desc: 'YOU BOUGHT' }), // a trade is not a dividend
  ];
  const lines = payLines(rows, ALL);
  expect(lines.map((l) => `${l.date} ${l.account} ${l.amount} ${l.drip ? l.drip.shares : 'none'}`)).toEqual([
    '2026-11-27 T1 2 none',
    '2026-11-27 T2 3 0.03',
    '2026-11-20 T1 1 0.01',
  ]);
  expect(payLines(rows, new Set(['T2']))).toHaveLength(1);
});

test('two payments of one ticker on one day pair in order; a reinvestment alone keeps its line', () => {
  const lines = payLines([paid('AAA', 1), paid('AAA', 4), bought('AAA', 1, 0.01), bought('AAA', 4, 0.04), bought('DDD', 2, 0.02)], ALL);
  expect(lines.map((l) => [l.symbol, l.amount, l.drip?.usd])).toEqual([['AAA', 1, 1], ['AAA', 4, 4], ['DDD', undefined, 2]]);
});

test('interest is told from dividends; the money market fund pays a dividend that buys its own shares at $1', () => {
  const lines = payLines([
    t({ symbol: '', net: 0.42, mnemonic: 'INT', desc: 'INTEREST EARNED CASH' }),
    paid('CORE', 0.05), bought('CORE', 0.05, 0.05),
  ], ALL);
  expect(lines.find((l) => l.symbol === '')).toMatchObject({ kind: 'interest', amount: 0.42, drip: null });
  expect(lines.find((l) => l.symbol === 'CORE')).toMatchObject({ kind: 'dividend', amount: 0.05, drip: { shares: 0.05, usd: 0.05, price: 1 } });
});

test('the name of the security is the description without the action, the ticker and the account type', () => {
  expect(securityName('DIVIDEND RECEIVED DEMO TR US QUALITY FD (AAA) (Cash)', 'AAA')).toBe('DEMO TR US QUALITY FD');
  expect(securityName('REINVESTMENT as of 2026-11-25 DEMO FUNDS TRUST (BBB) (Margin)', 'BBB')).toBe('DEMO FUNDS TRUST');
  expect(securityName('DIVIDEND RECEIVED DEMO GROUP INC COM STK USD0.01 (C.D) (Cash)', 'C.D')).toBe('DEMO GROUP INC COM STK USD0.01');
  expect(securityName('SOMETHING ELSE', '')).toBe('SOMETHING ELSE');
});

test('periods end today; totals add up what was paid, reinvested and left as cash', () => {
  expect(periodStart('1M', '2026-11-28')).toBe('2026-10-29');
  expect(periodStart('3M', '2026-11-28')).toBe('2026-08-29');
  expect(periodStart('YTD', '2026-11-28')).toBe('2026-01-01');
  expect(periodStart('1Y', '2026-11-28')).toBe('2025-11-29');
  expect(periodStart('All', '2026-11-28')).toBe('');
  expect(asActivityPeriod('3M')).toBe('3M');
  expect(asActivityPeriod('nope')).toBe('All'); // everything by default
  // drawn a part at a time: one more part, never more than there is
  expect(nextPage(ACTIVITY_PAGE, 950)).toBe(2 * ACTIVITY_PAGE);
  expect(nextPage(800, 950)).toBe(950);
  expect(nextPage(950, 950)).toBe(950);
  const lines = payLines([paid('AAA', 13.18), bought('AAA', 13.18, 0.131), paid('BBB', 0.01), paid('OLD', 7, { date: '2026-06-01' })], ALL);
  expect(inPeriod(lines, '1M', '2026-11-28').map((l) => l.symbol)).toEqual(['AAA', 'BBB']);
  expect(inPeriod(lines, 'All', '2026-11-28')).toHaveLength(3);
  expect(payTotals(inPeriod(lines, '1M', '2026-11-28'))).toEqual({ paid: 13.19, reinvested: 13.18, cash: 0.01, foreignTax: 0, fee: 0 });
});

test('a pending dividend is a line of its own: the amount comes from its words, nothing is reinvested or left as cash yet', () => {
  const pending = t({ symbol: 'PPP', net: 0, mnemonic: 'FRN', sub: 'OC', desc: 'DIV OF $0.08 PENDING REINVESTMENT as of 2026-11-27 DEMO CORPORATION PLC (PPP) (Cash)' });
  const lines = payLines([pending, paid('AAA', 1), bought('AAA', 1, 0.01)], ALL);
  const p = lines.find((l) => l.symbol === 'PPP')!;
  expect(p).toMatchObject({ amount: 0.08, pending: true, drip: null, name: 'DEMO CORPORATION PLC', kind: 'dividend' });
  expect(lines.find((l) => l.symbol === 'AAA')!.pending).toBe(false);
  expect(payTotals(lines)).toEqual({ paid: 1.08, reinvested: 1, cash: 0, foreignTax: 0, fee: 0 });
  // pending lines stand on top, whatever their date, then the newest first
  const mixed = payLines([paid('NEW', 2, { date: '2026-11-28' }), { ...pending, date: '2026-11-20' }, paid('OLD', 3, { date: '2026-11-10' })], ALL);
  expect(mixed.map((l) => l.symbol)).toEqual(['PPP', 'NEW', 'OLD']);
  // an amount with a comma
  expect(payLines([t({ symbol: 'BIG', net: 0, desc: 'DIV OF $1,234.50 PENDING REINVESTMENT as of 2026-11-27 BIG CO (BIG) (Cash)' })], ALL)[0]!.amount).toBe(1234.5);
});

test('the DRIP price is Fidelity\'s own; without it, worked out only for a buy big enough to trust the division', () => {
  const line = (rows: Txn[]) => payLines(rows, ALL)[0]!;
  expect(line([paid('AAA', 0.06), bought('AAA', 0.06, 0.001, { price: 92.34 })]).drip!.price).toBe(92.34);
  // 0.06 / 0.001 would say $60.00: no price is shown instead
  expect(line([paid('AAA', 0.06), bought('AAA', 0.06, 0.001)]).drip!.price).toBeUndefined();
  expect(line([paid('AAA', 13.18), bought('AAA', 13.18, 0.131)]).drip!.price).toBe(100.61);
});

test('two payments of one ticker on one day take the buys of their own dollars, whatever order Fidelity lists them in', () => {
  const t = (over: Partial<Parameters<typeof pairBuys>[0][number]>) => ({ account: 'T1', date: '2026-03-17', mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'AAA', qty: 0, net: 0, desc: '', cancelled: false, ...over });
  const pays = [t({ net: 0.08 }), t({ net: 2.84 })];
  const buys = [t({ mnemonic: 'RIN', sub: 'RN', dir: 'W', net: -2.84, qty: 0.036 }), t({ mnemonic: 'RIN', sub: 'RN', dir: 'W', net: -0.08, qty: 0.001 })];
  expect(pairBuys(pays, buys).map((b) => b?.net)).toEqual([-0.08, -2.84]);
  const lines = payLines([...pays, ...buys], new Set(['T1']));
  expect(lines.map((l) => [l.amount, l.drip?.usd, l.drip?.shares])).toEqual([[0.08, 0.08, 0.001], [2.84, 2.84, 0.036]]);
  // no buy of the same dollars: the next one left; a buy with no payment keeps a line of its own
  expect(pairBuys([t({ net: 1 })], [t({ net: -0.99 }), t({ net: -5 })]).map((b) => b?.net)).toEqual([-0.99, -5]);
  expect(pairBuys([t({ net: 1 }), t({ net: 2 })], [t({ net: -2 })]).map((b) => b?.net)).toEqual([undefined, -2]);
});

test('the totals line shows only the money parts that are not zero (owner 2026-12-03)', () => {
  const all = payLines([paid('AAA', 13.18), bought('AAA', 13.18, 0.131), paid('BBB', 0.01)], ALL);
  expect(payParts(all)).toEqual([{ part: 'paid', usd: 13.19 }, { part: 'reinvested', usd: 13.18 }, { part: 'cash', usd: 0.01 }]);
  // everything reinvested: no Left as cash
  expect(payParts(payLines([paid('AAA', 2), bought('AAA', 2, 0.02)], ALL))).toEqual([{ part: 'paid', usd: 2 }, { part: 'reinvested', usd: 2 }]);
  // nothing reinvested: no Reinvested
  expect(payParts(payLines([paid('BBB', 0.4)], ALL)).map((x) => x.part)).toEqual(['paid', 'cash']);
  expect(payParts([])).toEqual([]);
});

test('the Activity pills grow with the history read: 2Y, 3Y, 5Y, 10Y once covered in full, a week of slack, All last', () => {
  const today = '2026-12-05';
  expect(activityPeriods(null, today)).toEqual(['1M', '3M', 'YTD', '1Y', 'All']); // nothing read: the short list
  expect(activityPeriods('2026-03-01', today)).toEqual(['1M', '3M', 'YTD', '1Y', 'All']); // 1Y stays even when not covered
  expect(activityPeriods('2024-12-12', today)).toEqual(['1M', '3M', 'YTD', '1Y', '2Y', 'All']); // 2Y start Dec 5 + 7 days
  expect(activityPeriods('2024-12-13', today)).toEqual(['1M', '3M', 'YTD', '1Y', 'All']); // a day past the slack
  expect(activityPeriods('2023-11-20', today)).toEqual(['1M', '3M', 'YTD', '1Y', '2Y', '3Y', 'All']);
  expect(activityPeriods('2018-01-04', today)).toEqual(['1M', '3M', 'YTD', '1Y', '2Y', '3Y', '5Y', 'All']);
  expect(activityPeriods('2016-12-12', today)).toEqual(['1M', '3M', 'YTD', '1Y', '2Y', '3Y', '5Y', '10Y', 'All']);
  // YTD placed by its length, as on the balance charts: in January it is shorter than 1M
  expect(activityPeriods('2023-01-02', '2026-01-20')).toEqual(['YTD', '1M', '3M', '1Y', '2Y', '3Y', 'All']);
  expect(periodStart('2Y', '2026-12-05')).toBe('2024-12-06');
  expect(periodStart('10Y', '2026-12-05')).toBe('2016-12-06');
  expect(asActivityPeriod('5Y')).toBe('5Y');
});

test('a saved period the history does not cover yet draws All and stays saved; the earliest row of any kind counts', () => {
  const periods = activityPeriods('2025-06-01', '2026-12-05');
  expect(shownActivityPeriod('3Y', periods)).toBe('All');
  expect(shownActivityPeriod('1Y', periods)).toBe('1Y');
  const rows = [paid('AAA', 1, { date: '2025-03-01' }), t({ account: 'T2', date: '2023-01-10', mnemonic: 'BOT', cat: 'TR', sub: '', dir: 'W', net: -50, qty: 1, desc: 'YOU BOUGHT' }), paid('AAA', 2, { account: 'T9', date: '2010-01-01' })];
  expect(earliestDay(rows, new Set(['T1']))).toBe('2025-03-01');
  expect(earliestDay(rows, ALL)).toBe('2023-01-10'); // a buy, not a payment
  expect(earliestDay(rows)).toBe('2010-01-01'); // the 401k: every row of its one account
  expect(earliestDay([], ALL)).toBeNull();
});

test('distYields: the Dist. rate of a held ticker, the first one found; none for a ticker without it', () => {
  const y = distYields([{ symbol: 'AAA', distRate: 4.25 }, { symbol: 'AAA', distRate: 9 }, { symbol: ' BBB ', distRate: 0 }, { symbol: 'CCC' }, { distRate: 3 }]);
  expect(y.get('AAA')).toBe(4.25);
  expect(y.get('BBB')).toBe(0);
  expect(y.has('CCC')).toBe(false);
  expect(y.size).toBe(2);
});

test('securityKinds: Equity and REITs are a Stock, ETFs, mutual and money market funds a Fund; first position wins', () => {
  const k = securityKinds([
    { symbol: 'EQ', securityType: 'Equity' }, { symbol: 'RT', securityType: 'Others', securitySubType: 'REITS' },
    { symbol: 'ET', securityType: 'Exchange Traded' }, { symbol: 'MF', securityType: 'Mutual Fund' }, { symbol: 'MM', securityType: 'Money Market' },
    { symbol: 'EQ', securityType: 'Exchange Traded' }, { securityType: 'Equity' },
  ] as unknown as Parameters<typeof securityKinds>[0]);
  expect(Array.from(k.entries())).toEqual([['EQ', 'stock'], ['RT', 'stock'], ['ET', 'fund'], ['MF', 'fund'], ['MM', 'fund']]);
});

test('the cash a payment left: all of it with no DRIP, the cents the buy did not spend with DRIP (owner 2026-12-07)', () => {
  const line = (rows: Txn[]) => payLines(rows, ALL)[0]!;
  // $1 paid, the buy spent $0.99: a cent stays in the account
  const one = line([paid('AAA', 1), bought('AAA', 0.99, 0.001, { price: 990 })]);
  expect([one.amount, one.drip!.usd, cashLeft(one)]).toEqual([1, 0.99, 0.01]);
  // $0.05 paid, $0.04 bought
  expect(cashLeft(line([paid('AAA', 0.05), bought('AAA', 0.04, 0.002, { price: 20.21 })]))).toBe(0.01);
  // all of it reinvested: nothing left
  expect(cashLeft(line([paid('AAA', 0.95), bought('AAA', 0.95, 0.019, { price: 51.06 })]))).toBe(0);
  // no DRIP: the whole payment
  expect(cashLeft(line([paid('BBB', 0.06)]))).toBe(0.06);
  // a buy above the payment never shows a minus
  expect(cashLeft(line([paid('AAA', 0.5), bought('AAA', 0.52, 0.01, { price: 52 })]))).toBe(0);
  // pending: not known yet
  expect(cashLeft({ amount: 0.08, drip: null, pending: true })).toBe(0);
  // the totals count the cents left beside a DRIP too
  expect(payTotals(payLines([paid('AAA', 1), bought('AAA', 0.99, 0.001, { price: 990 }), paid('BBB', 0.06)], ALL))).toEqual({ paid: 1.06, reinvested: 0.99, cash: 0.07, foreignTax: 0, fee: 0 });
});

test('a foreign dividend gets its FOREIGN TAX PAID row: it is not cash, and the cash left is what remains (owner 2026-12-07)', () => {
  const tax = (symbol: string, net: number, date: string): Txn => t({ symbol, net: -net, mnemonic: 'FRN', sub: 'TX', cat: 'ZZ', dir: 'W', date, desc: `FOREIGN TAX PAID DEMO ADR (${symbol}) (Cash)` });
  const frn = (symbol: string, net: number): Txn => ({ ...paid(symbol, net), mnemonic: 'FRN' });
  // $1.00 paid, $0.79 reinvested, $0.21 tax posted two days before: no cash left
  const one = payLines([frn('FFF', 1), bought('FFF', 0.79, 0.01, { price: 79 }), tax('FFF', 0.21, '2026-11-23')], ALL)[0]!;
  expect([one.foreignTax, cashLeft(one)]).toEqual([0.21, 0]);
  // the tax row is not a line of its own
  expect(payLines([tax('FFF', 0.21, '2026-11-23')], ALL)).toEqual([]);
  // a tax and a real cent left
  const both = payLines([frn('FFF', 1), bought('FFF', 0.78, 0.01, { price: 78 }), tax('FFF', 0.21, '2026-11-25')], ALL)[0]!;
  expect([both.foreignTax, cashLeft(both)]).toEqual([0.21, 0.01]);
  // no DRIP: the payment less its tax stayed as cash
  const cash = payLines([frn('FFF', 1), tax('FFF', 0.15, '2026-11-25')], ALL)[0]!;
  expect([cash.foreignTax, cashLeft(cash)]).toEqual([0.15, 0.85]);
  // too long before the payment, after it, another ticker or another account: not this payment's tax
  expect(payLines([frn('FFF', 1), tax('FFF', 0.15, '2026-11-01')], ALL)[0]!.foreignTax).toBeUndefined();
  expect(payLines([frn('FFF', 1), tax('FFF', 0.15, '2026-11-28')], ALL)[0]!.foreignTax).toBeUndefined();
  expect(payLines([frn('FFF', 1), tax('GGG', 0.15, '2026-11-24')], ALL)[0]!.foreignTax).toBeUndefined();
  expect(WITHHELD_DAYS).toBe(7);
  // the totals: paid = reinvested + cash + foreign tax
  const lines = payLines([frn('FFF', 1), bought('FFF', 0.78, 0.01, { price: 78 }), tax('FFF', 0.21, '2026-11-25'), paid('BBB', 0.06)], ALL);
  expect(payTotals(lines)).toEqual({ paid: 1.06, reinvested: 0.78, cash: 0.07, foreignTax: 0.21, fee: 0 });
  expect(payParts(lines).map((x) => x.part)).toEqual(['paid', 'reinvested', 'cash', 'foreignTax']);
});

test('an ADR fee is withheld like the foreign tax: a FEE CHARGED row of the ticker before the payment, not cash', () => {
  const fee = (symbol: string, net: number, date: string): Txn => t({ symbol, net: -net, mnemonic: 'FEE', sub: 'OC', cat: 'ZZ', dir: 'W', date, desc: `FEE CHARGED as of ${date} DEMO ADR (${symbol}) (Cash)` });
  const tax = (symbol: string, net: number, date: string): Txn => t({ symbol, net: -net, mnemonic: 'FRN', sub: 'TX', cat: 'ZZ', dir: 'W', date, desc: `FOREIGN TAX PAID DEMO ADR (${symbol}) (Cash)` });
  const frn = (symbol: string, net: number): Txn => ({ ...paid(symbol, net), mnemonic: 'FRN' });
  // $1.00 paid, $0.94 reinvested, a $0.06 fee four days before
  const one = payLines([frn('FFF', 1), bought('FFF', 0.94, 0.01, { price: 94 }), fee('FFF', 0.06, '2026-11-23')], ALL)[0]!;
  expect([one.fee, one.foreignTax, cashLeft(one)]).toEqual([0.06, undefined, 0]);
  // both: the tax first, then the fee of what is left
  const both = payLines([frn('FFF', 1), bought('FFF', 0.75, 0.01, { price: 75 }), tax('FFF', 0.21, '2026-11-25'), fee('FFF', 0.04, '2026-11-24')], ALL)[0]!;
  expect([both.foreignTax, both.fee, cashLeft(both)]).toEqual([0.21, 0.04, 0]);
  expect(payTotals([both])).toEqual({ paid: 1, reinvested: 0.75, cash: 0, foreignTax: 0.21, fee: 0.04 });
  // a fee with no ticker is not a dividend's
  expect(payLines([frn('FFF', 1), { ...fee('FFF', 0.06, '2026-11-23'), symbol: '' }], ALL)[0]!.fee).toBeUndefined();
});

test('under a payment: the cash it added, then what Fidelity withheld only when it did; nothing while pending (owner 2026-12-07)', () => {
  expect(payNotes({ amount: 0.06, drip: null, pending: false, foreignTax: 0.01 })).toEqual([{ part: 'cash', usd: 0.05 }, { part: 'foreignTax', usd: 0.01 }]);
  expect(payNotes({ amount: 0.05, drip: { shares: 0.002, usd: 0.04, price: 20.21 }, pending: false, foreignTax: 0.01 })).toEqual([{ part: 'foreignTax', usd: 0.01 }]);
  expect(payNotes({ amount: 1, drip: null, pending: false, foreignTax: 0.9, fee: 0.1 })).toEqual([{ part: 'foreignTax', usd: 0.9 }, { part: 'fee', usd: 0.1 }]);
  expect(payNotes({ amount: 0.06, drip: null, pending: false })).toEqual([{ part: 'cash', usd: 0.06 }]);
  expect(payNotes({ amount: 0.5, drip: null, pending: true, foreignTax: 0.05 })).toEqual([]);
});

test('copies of one withheld row do not add up: a payment takes one row of each kind (owner 2026-12-07)', () => {
  const tax = (symbol: string, net: number, date: string): Txn => t({ symbol, net: -net, mnemonic: 'FRN', sub: 'TX', cat: 'ZZ', dir: 'W', date, desc: `FOREIGN TAX PAID DEMO ADR (${symbol}) (Cash)` });
  const frn = (symbol: string, net: number): Txn => ({ ...paid(symbol, net), mnemonic: 'FRN' });
  const copies = (n: number) => Array.from({ length: n }, () => tax('FFF', 0.1, '2026-11-23'));
  const drip = payLines([frn('FFF', 0.5), bought('FFF', 0.4, 0.02, { price: 20 })].concat(copies(4)), ALL)[0]!;
  expect([drip.foreignTax, cashLeft(drip)]).toEqual([0.1, 0]);
  const cash = payLines([frn('FFF', 0.6)].concat(copies(5)), ALL)[0]!;
  expect([cash.foreignTax, cashLeft(cash)]).toEqual([0.1, 0.5]);
});

test('a capital gain distribution and a return of capital are lines of their own, not dividends (FIN6)', () => {
  // three made-up rows of one fund in December: a qualified dividend, then a long-term capital gain, a return of capital
  const rows = [
    paid('AAA', 40, { date: '2026-12-01', qualified: 'yes' }),
    paid('AAA', 120, { date: '2026-12-18', desc: 'LONG-TERM CAP GAIN AAA DEMO FUND (AAA) (Cash)' }),
    paid('AAA', 50, { date: '2026-12-29', desc: 'RETURN OF CAPITAL AAA DEMO FUND (AAA) (Cash)' }),
  ];
  const lines = payLines(rows, ALL);
  expect(lines.map((l) => `${l.date} ${l.kind} ${l.name} ${l.amount}`)).toEqual([
    '2026-12-29 roc AAA DEMO FUND 50',
    '2026-12-18 capgain AAA DEMO FUND 120',
    '2026-12-01 dividend AAA DEMO FUND 40',
  ]);
  // whatever category Fidelity files them under, they are still payments of their kind
  expect(payLines([paid('AAA', 7, { cat: 'XX', desc: 'SHORT-TERM CAP GAIN AAA DEMO FUND (AAA) (Cash)' })], ALL)[0]!.kind).toBe('capgain');
});
