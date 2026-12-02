/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { TAX_SUB, incomeTax, shareOf, taxLines, taxRow, taxableOf } from './income-tax';
import type { Txn } from '../../shared/transactions';

const pay = (account: string, date: string, net: number, o: Partial<Txn> = {}): Txn => ({ account, date, mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'KO', qty: 0, net, desc: 'DIVIDEND RECEIVED', cancelled: false, ...o });
const ACCOUNTS = [{ number: 'R1', name: 'Demo ROTH IRA', group: 'Retirement' }, { number: 'D1', name: 'Demo IRA', group: 'Retirement', type: 'Traditional IRA' }, { number: 'T1', name: 'Demo', group: 'Investment', type: 'Brokerage' }];

test('income by tax: sheltered accounts first, then the taxable ones by Fidelity\'s mark, interest and not marked yet', () => {
  const rows = [
    pay('R1', '2026-03-01', 10, { qualified: 'yes' }), // a Roth stays tax-free whatever the mark
    pay('D1', '2026-03-02', 4),
    pay('T1', '2026-03-03', 3, { qualified: 'yes' }),
    pay('T1', '2026-03-04', 2, { qualified: 'no' }),
    pay('T1', '2026-03-05', 1.5, { mnemonic: 'INT', desc: 'INTEREST EARNED' }),
    pay('T1', '2026-03-06', 0.25),
    pay('T1', '2026-03-07', 9, { cancelled: true }),
    pay('T1', '2026-03-08', 9, { dir: 'W' }), // the reinvestment buy is not income
    pay('T1', '2025-12-31', 9, { qualified: 'yes' }), // before the period
    pay('X9', '2026-03-09', 9), // an account not shown
  ];
  const x = incomeTax(rows, ACCOUNTS, '2026-01-01', '2026-12-31');
  expect(x).toEqual({ free: 10, deferred: 4, qualified: 3, ordinary: 2, interest: 1.5, unmarked: 0.25 });
  expect(taxableOf(x)).toBe(6.75);
  expect(shareOf(x.qualified, x.qualified + x.ordinary)).toBe(60);
  expect(shareOf(1, 0)).toBeNull();
  // the kind chips cut it like Received
  expect(incomeTax(rows, ACCOUNTS, '2026-01-01', '2026-12-31', (t) => t.symbol !== 'KO')).toEqual({ free: 0, deferred: 0, qualified: 0, ordinary: 0, interest: 0, unmarked: 0 });
});

test('the tax lines of the Income card: shelters only when shown, interest and not marked only when some tile has them', () => {
  const zero = { free: 0, deferred: 0, qualified: 0, ordinary: 0, interest: 0, unmarked: 0 };
  expect(taxLines(ACCOUNTS, [zero])).toEqual(['free', 'deferred', 'taxable', 'qualified', 'ordinary']);
  expect(taxLines([ACCOUNTS[2]!], [zero, { ...zero, interest: 1 }, { ...zero, unmarked: 2 }])).toEqual(['taxable', 'qualified', 'ordinary', 'interest', 'unmarked']);
  expect(taxLines([ACCOUNTS[0]!], [zero])).toEqual(['free', 'taxable', 'qualified', 'ordinary']);
});

test('a tax row: top lines as shares of Received, Qualified and Ordinary of the marked dividends, the rest without a share', () => {
  const x = { free: 10, deferred: 4, qualified: 3, ordinary: 2, interest: 1.5, unmarked: 0.25 };
  expect(taxRow('free', x, 20.75)).toEqual({ usd: 10, share: shareOf(10, 20.75) });
  expect(taxRow('taxable', x, 20.75)).toEqual({ usd: 6.75, share: shareOf(6.75, 20.75) });
  expect(taxRow('qualified', x, 20.75)).toEqual({ usd: 3, share: 60 });
  expect(taxRow('ordinary', x, 20.75)).toEqual({ usd: 2, share: 40 });
  expect(taxRow('interest', x, 20.75)).toEqual({ usd: 1.5 });
  expect(taxRow('qualified', { ...x, qualified: 0, ordinary: 0 }, 20.75)).toEqual({ usd: 0, share: null });
  expect(Array.from(TAX_SUB)).toEqual(['qualified', 'ordinary', 'interest', 'unmarked']);
});
