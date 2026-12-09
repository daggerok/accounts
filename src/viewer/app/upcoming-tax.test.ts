/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { upcomingTax } from './upcoming-tax';
import { upcomingDividends } from './dividends';
import type { Account, Position } from '../../shared/model';

// made-up accounts and payouts
const ACCOUNTS: Account[] = [{ number: 'R1', name: 'Demo ROTH IRA', group: 'Retirement', type: 'ROTH IRA', asOf: '' }, { number: 'T1', name: 'Demo', group: 'Investment', type: 'Brokerage', asOf: '' }];
const pos = (account: string, symbol: string, quantity: number, dividendAmount: number): Position => ({ account, kind: 'position', symbol, description: symbol, quantity, dividendAmount, exDate: '2026-12-10', payDate: '2026-12-20', fields: {} });

test('upcoming payouts by tax: each account its own share, a part with nothing left out', () => {
  const ps = [pos('R1', 'KO', 10, 0.5), pos('T1', 'KO', 20, 0.5), pos('T1', 'JEPI', 100, 0.4), pos('T1', 'NEW', 5, 1)];
  const divs = upcomingDividends(ps, '2026-12-02');
  const side = (u: { symbol: string }) => (u.symbol === 'KO' ? 'qualified' as const : u.symbol === 'JEPI' ? 'ordinary' as const : null);
  // KO: 5 tax-free in the Roth, 10 qualified in the brokerage; JEPI 40 ordinary; NEW 5 unknown
  expect(upcomingTax(divs, ps, ACCOUNTS, side)).toEqual([{ part: 'free', usd: 5 }, { part: 'qualified', usd: 10 }, { part: 'ordinary', usd: 40 }, { part: 'unknown', usd: 5 }]);
  // only the Roth shown: tax-free alone
  expect(upcomingTax(divs, ps, [ACCOUNTS[0]!], side)).toEqual([{ part: 'free', usd: 5 }]);
  // no qualified at all: Tax-free / Ordinary (the owner's example)
  expect(upcomingTax(divs, ps, ACCOUNTS, (u) => (u.symbol === 'KO' ? 'ordinary' : null)).map((x) => x.part)).toEqual(['free', 'ordinary', 'unknown']);
  expect(upcomingTax([], ps, ACCOUNTS, side)).toEqual([]);
});
