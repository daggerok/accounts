/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { paidDividends, paidTax, pastBy, sortPaid } from './paid-dividends';
import { PAST_WINDOWS, windowStart } from './dividends';
import type { Account, Position } from '../../shared/model';
import type { Txn } from '../../shared/transactions';

// made-up accounts, positions and payments; today is 2026-12-10, the window MTD
const ACCOUNTS: Account[] = [{ number: 'R1', name: 'Demo ROTH IRA', group: 'Retirement', type: 'ROTH IRA', asOf: '' }, { number: 'T1', name: 'Demo', group: 'Investment', type: 'Brokerage', asOf: '' }];
const pos = (account: string, symbol: string, o: Partial<Position>): Position => ({ account, kind: 'position', symbol, description: symbol, securityType: 'Equity', quantity: 10, fields: {}, ...o });
const PS = [
  pos('R1', 'KO', { exDate: '2026-12-01', payDate: '2026-12-05', dividendAmount: 0.5 }), // paid on 12-05 (5.00)
  pos('T1', 'KO', { exDate: '2026-12-01', payDate: '2026-12-05', dividendAmount: 0.5 }), // paid on 12-05 (5.00)
  pos('T1', 'HD', { exDate: '2026-12-03', payDate: '2026-12-17', dividendAmount: 2 }), // earned, paid on 12-17: 20 to come
  pos('T1', 'NOV', { exDate: '2026-11-25', payDate: '2026-12-08', dividendAmount: 1 }), // ex in November, paid in December
  pos('T1', 'VOO', { securityType: 'Exchange Traded', exDate: '2026-12-20', payDate: '2026-12-26', dividendAmount: 1 }), // still ahead
];
const pay = (account: string, symbol: string, date: string, net: number, o: Partial<Txn> = {}): Txn => ({ account, date, mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol, qty: 0, net, desc: 'DIVIDEND RECEIVED', cancelled: false, ...o });
const ROWS = [
  pay('R1', 'KO', '2026-12-05', 5),
  pay('T1', 'KO', '2026-12-05', 5, { qualified: 'yes' }),
  pay('T1', 'NOV', '2026-12-08', 10, { qualified: 'no' }),
  pay('T1', 'OLD', '2026-12-02', 2), // a sold ticker: only by its pay date
  pay('T1', 'HD', '2026-12-04', 0, { desc: 'DIV OF $20.00 PENDING REINVESTMENT' }), // pending: no money yet
];
const SIDE = (s: string) => (s === 'HD' || s === 'KO' ? 'qualified' as const : null);
const TODAY = '2026-12-10';
const rows = (by: { ex: boolean; pay: boolean }) => paidDividends(ROWS, ACCOUNTS, PS, 'all', '2026-12-01', TODAY, by, SIDE).map((r) => [r.u.symbol, r.u.payout, r.due]);

test('the past windows: the month or quarter so far, or a month or three back, up to today', () => {
  expect(PAST_WINDOWS.map((w) => windowStart('2026-12-02', w))).toEqual(['2026-12-01', '2026-11-03', '2026-10-01', '2026-09-03']);
});

test('which date puts a dividend in the past window: the chosen date chips, else the pay date', () => {
  expect(pastBy(['exDate', 'frequency', 'payout'])).toEqual({ ex: true, pay: false });
  expect(pastBy(['payDate'])).toEqual({ ex: false, pay: true });
  expect(pastBy(['payDate', 'exDate'])).toEqual({ ex: true, pay: true });
  expect(pastBy(['payout'])).toEqual({ ex: false, pay: true });
});

test('past dividends by ex date: earned this month, paid or still to come; by pay date: the money paid; both: either', () => {
  // ex date in December: KO paid (real money), HD earned and still to come (20 at today's shares); NOV's ex date was in
  // November; the sold OLD has no known ex date: its pay date in December counts (owner 2026-12-04: "no past as well")
  expect(rows({ ex: true, pay: false })).toEqual([['KO', 10, 0], ['HD', 20, 20], ['OLD', 2, 0]]);
  // pay date in December: KO, NOV and the sold OLD; HD pays on the 17th
  expect(rows({ ex: false, pay: true })).toEqual([['KO', 10, 0], ['NOV', 10, 0], ['OLD', 2, 0]]);
  expect(rows({ ex: true, pay: true })).toEqual([['KO', 10, 0], ['HD', 20, 20], ['NOV', 10, 0], ['OLD', 2, 0]]);
  // the ETFs chip: no ETF paid or went ex this month
  expect(paidDividends(ROWS, ACCOUNTS, PS, 'fund', '2026-12-01', TODAY, { ex: true, pay: true }, SIDE)).toEqual([]);
});

test('the past money by tax and the order of the rows', () => {
  // KO 5 in the Roth (tax-free) and 5 marked qualified, HD 20 expected qualified, NOV 10 ordinary, OLD 2 not marked yet
  expect(paidTax(ROWS, ACCOUNTS, PS, 'all', '2026-12-01', TODAY, { ex: true, pay: true }, SIDE)).toEqual([{ part: 'free', usd: 5 }, { part: 'qualified', usd: 25 }, { part: 'ordinary', usd: 10 }, { part: 'unmarked', usd: 2 }]);
  const all = paidDividends(ROWS, ACCOUNTS, PS, 'all', '2026-12-01', TODAY, { ex: true, pay: true }, SIDE);
  expect(sortPaid(all, [], TODAY).map((r) => r.u.symbol)).toEqual(['HD', 'NOV', 'KO', 'OLD']); // the newest pay date first (HD's is the 17th)
  expect(sortPaid(all, ['payout'], TODAY).map((r) => r.u.symbol)).toEqual(['HD', 'NOV', 'KO', 'OLD']); // KO and NOV both 10: the newer pay first
  expect(sortPaid(all, ['exDate'], TODAY).map((r) => r.u.symbol)).toEqual(['HD', 'KO', 'NOV', 'OLD']);
});

test('a view with no Ex-date column: every payment of the window still counts by its pay date', () => {
  const bare = PS.map((p) => ({ ...p, exDate: undefined, payDate: undefined, dividendAmount: undefined }));
  expect(paidDividends(ROWS, ACCOUNTS, bare, 'all', '2026-12-01', TODAY, { ex: true, pay: false }, SIDE).map((r) => [r.u.symbol, r.u.payout])).toEqual([['OLD', 2], ['KO', 10], ['NOV', 10]]);
});
