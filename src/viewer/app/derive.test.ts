/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { ROWS, SIDEBAR } from '../../shared/fixtures/grid';
import type { Account } from '../../shared/model';
import { buildDataset } from '../../shared/parse';
import { kindOf } from '../../shared/security-kind';
import { sortAccounts } from './account-order';
import { accountsTotal, asKind, kindCounts, movers, ofKind, positionsIn, securityKind, totalsOf } from './derive';

const ds = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: 't' });

const acct = (number: string, extra: Partial<Account> = {}): Account => ({ number, name: number, group: 'G', asOf: 't', ...extra });

test('totals and movers', () => {
  const tot = totalsOf(ds.accounts);
  expect(tot.balance).toBe(2325.5);
  expect(tot.todayGl).toBeCloseTo(8.3);
  expect(tot.cash).toBe(25.5);
  const m = movers(positionsIn(ds, ds.accounts));
  expect(m.top.map((p) => p.symbol)).toEqual(['AAAA']);
  expect(m.bottom.map((p) => p.symbol)).toEqual(['BBBB']);
});

test('movers by % or $: the worst loser last; accounts sorted by the chosen measure', () => {
  const p = (symbol: string, todayGl: number, todayGlPct: number) => ({ account: 'A', kind: 'position' as const, symbol, description: '', todayGl, todayGlPct, fields: {} });
  const ps = [p('BIGUSD', 50, 1), p('BIGPCT', 2, 30), p('LOSS1', -1, -9), p('LOSS2', -20, -2), p('MID', 5, 5)];
  expect(movers(ps, 2, 'pct').top.map((x) => x.symbol)).toEqual(['BIGPCT', 'MID']);
  expect(movers(ps, 2, 'usd').top.map((x) => x.symbol)).toEqual(['BIGUSD', 'MID']);
  expect(movers(ps, 2, 'pct').bottom.map((x) => x.symbol)).toEqual(['LOSS2', 'LOSS1']); // -2% then -9% at the very bottom
  expect(movers(ps, 2, 'usd').bottom.map((x) => x.symbol)).toEqual(['LOSS1', 'LOSS2']); // -$1 then -$20 at the very bottom
  // the big window passes Infinity: every gainer and every loser, none cut off
  expect(movers(ps, Infinity, 'pct').top.map((x) => x.symbol)).toEqual(['BIGPCT', 'MID', 'BIGUSD']);
  expect(movers(ps, Infinity, 'pct').bottom.map((x) => x.symbol)).toEqual(['LOSS2', 'LOSS1']);
  const accs = [{ number: '1', name: 'a', group: 'g', balance: 10, todayGl: 5, todayGlPct: 50, totalGl: -1, totalGlPct: -10, asOf: 't' }, { number: '2', name: 'b', group: 'g', balance: 20, todayGl: 1, todayGlPct: 5, totalGl: 3, totalGlPct: 15, asOf: 't' }];
  expect(sortAccounts(accs, 'value').map((a) => a.number)).toEqual(['2', '1']);
  expect(sortAccounts(accs, 'todayUsd').map((a) => a.number)).toEqual(['1', '2']);
  // by beta: the largest first, an account without one last
  expect(sortAccounts(accs, 'beta', (n) => (n === '2' ? 1.2 : 0.8)).map((a) => a.number)).toEqual(['2', '1']);
  expect(sortAccounts(accs, 'beta', (n) => (n === '1' ? 0.8 : undefined)).map((a) => a.number)).toEqual(['1', '2']);
  expect(sortAccounts(accs, 'totalPct').map((a) => a.number)).toEqual(['2', '1']);
});

test('ETF or stock by the security type', () => {
  const p = positionsIn(ds, ds.accounts)[1]!;
  expect(kindOf({ ...p, securityType: 'Exchange Traded' })).toBe('etf');
  expect(kindOf({ ...p, securityType: 'Equity' })).toBe('stock');
  expect(kindOf({ ...p, securityType: 'Others', securitySubType: 'REITS' })).toBe('stock');
  expect(kindOf({ ...p, securityType: 'Mutual Fund' })).toBe('other');
  const ps = [{ ...p, symbol: 'E', securityType: 'Exchange Traded' }, { ...p, symbol: 'S', securityType: 'Equity' }, { ...p, symbol: 'M', securityType: 'Mutual Fund' }, { ...p, symbol: 'Q', securityType: 'Money Market' }];
  // Funds = every security that is not a stock (owner 2026-12-06): ETFs, mutual funds, money market
  expect(ps.map(securityKind)).toEqual(['fund', 'stock', 'fund', 'fund']);
  expect(ofKind(ps, 'fund').map((x) => x.symbol)).toEqual(['E', 'M', 'Q']);
  expect(ofKind(ps, 'stock').map((x) => x.symbol)).toEqual(['S']);
  expect(ofKind(ps, 'all')).toHaveLength(4);
});

test('kindCounts counts the securities of each kind, cash and pending lines are none', () => {
  const p = positionsIn(ds, ds.accounts)[1]!;
  const ps = [
    { ...p, symbol: 'E', kind: 'position' as const, securityType: 'Exchange Traded' },
    { ...p, symbol: 'S', kind: 'position' as const, securityType: 'Equity' },
    { ...p, symbol: 'M', kind: 'position' as const, securityType: 'Mutual Fund' },
    { ...p, symbol: 'C', kind: 'core' as const },
    { ...p, symbol: '', kind: 'pending' as const },
  ];
  expect(kindCounts(ps)).toEqual({ all: 3, fund: 2, stock: 1 });
  expect(kindCounts([])).toEqual({ all: 0, fund: 0, stock: 0 });
});

test('both or none of the Funds and Stocks boxes is every security', () => {
  const p = positionsIn(ds, ds.accounts)[1]!;
  expect(ofKind([{ ...p, securityType: 'Mutual Fund' }], 'none')).toHaveLength(1);
});

test('asKind keeps a known kind and falls back to all; a saved ETFs choice becomes Funds', () => {
  ['fund', 'stock', 'none'].forEach((k) => expect<string>(asKind(k)).toBe(k));
  expect(asKind('etf')).toBe('fund');
  ['all', undefined, 5, 'junk'].forEach((k) => expect(asKind(k)).toBe('all'));
});

test('totalsOf: a zero balance or a missing cost basis gives no percent', () => {
  const a = totalsOf([acct('A', { balance: 0, todayGl: 5, totalGl: 3 })]);
  expect(a.todayGlPct).toBeNull();
  expect(a.totalGlPct).toBeNull();
  const b = totalsOf([acct('B', { balance: 110, todayGl: 10, totalGl: 20, costBasis: 100 })]);
  expect(b.todayGlPct).toBeCloseTo(10);
  expect(b.totalGlPct).toBeCloseTo(20);
});

test('accountsTotal: the Accounts card total line only for two or more accounts, its percents from the sums', () => {
  expect(accountsTotal([])).toBeNull();
  expect(accountsTotal([acct('A', { balance: 110, todayGl: 10, totalGl: 20, costBasis: 100 })])).toBeNull();
  const two = accountsTotal([acct('A', { balance: 110, todayGl: 10, totalGl: 20, costBasis: 100 }), acct('B', { balance: 90, todayGl: -5, totalGl: -30, costBasis: 120 })])!;
  expect(two.balance).toBe(200);
  expect(two.todayGl).toBe(5);
  expect(two.todayGlPct).toBeCloseTo((5 / 195) * 100); // of the value before today: 200 - 5
  expect(two.totalGl).toBe(-10);
  expect(two.totalGlPct).toBeCloseTo((-10 / 220) * 100); // of the summed cost basis
});
