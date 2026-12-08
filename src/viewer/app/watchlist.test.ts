/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Account, Position } from '../../shared/model';
import { exportTickers, skipped, tradingViewTxt, watchlist, watchlistCsv, watchlistFile, watchlistTxt } from './watchlist';

// made-up accounts and positions
const A: Account[] = [{ number: 'X1', name: 'Joint', group: 'Investment', balance: 0, todayGl: 0, todayGlPct: 0, asOf: '' }, { number: 'X2', name: 'Roth', group: 'Retirement', balance: 0, todayGl: 0, todayGlPct: 0, asOf: '' }];
const p = (account: string, symbol: string, type: string, cap?: number, kind: Position['kind'] = 'position'): Position =>
  ({ account, kind, symbol, description: `${symbol} DEMO`, securityType: type, marketCap: cap, marketCapText: cap ? `$${cap}` : undefined, fields: {} }) as Position;
const PS = [
  p('X1', 'AAA', 'Equity', 500), p('X2', 'AAA', 'Equity', 500), p('X1', 'EEE', 'Exchange Traded', 900), p('X1', 'BRK/B', 'Equity', 1000),
  p('X1', 'SPAXX', 'Core', undefined, 'core'), p('X2', 'SGOV', 'Exchange Traded', 50), p('X1', 'FXAIX', 'Mutual Fund'), p('X3', 'ZZZ', 'Equity', 9999),
];

test('every held ticker of the shown accounts once, largest market cap first, cash core and SGOV left out', () => {
  const rows = watchlist(PS, A, 'all');
  expect(rows.map((r) => r.symbol)).toEqual(['BRK/B', 'EEE', 'AAA', 'FXAIX']); // ZZZ is in an account not shown
  expect(rows.find((r) => r.symbol === 'AAA')!.accounts).toEqual(['Joint', 'Roth']);
  expect(watchlist(PS, A, 'fund').map((r) => r.symbol)).toEqual(['EEE', 'FXAIX']); // Funds: the ETF and the mutual fund
  expect(watchlist(PS, A, 'stock').map((r) => r.symbol)).toEqual(['BRK/B', 'AAA']);
  expect(watchlist(PS, [A[1]!], 'all').map((r) => r.symbol)).toEqual(['AAA']);
  expect(skipped('SPAXX**')).toBe(true);
});

test('the exports: one ticker a line, TradingView sections, CSV with a header, a file name', () => {
  const rows = watchlist(PS, A, 'stock');
  expect(watchlistTxt(rows)).toBe('BRKB\nNYSE:BRK.B\nAAA\n');
  expect(tradingViewTxt('All accounts, Stocks', rows)).toBe('###All accounts  Stocks\nBRKB,NYSE:BRK.B,AAA\n');
  expect(watchlistCsv(rows)).toBe('Symbol,Name,Market cap,Type,Accounts\nBRK/B,BRK/B DEMO,1000,Stock,Joint\nAAA,AAA DEMO,500,Stock,Joint; Roth\n');
  expect(watchlistCsv([{ symbol: 'Q', name: 'A, "B"', kind: 'other', accounts: [] }])).toBe('Symbol,Name,Market cap,Type,Accounts\nQ,"A, ""B""",,Other,\n');
  expect(watchlistFile('All accounts · Stocks', '2026-12-01', 'txt', true)).toBe('accounts-watchlist-all-accounts-stocks-tradingview-2026-12-01.txt');
  expect(watchlistFile('', '2026-12-01', 'csv')).toBe('accounts-watchlist-all-2026-12-01.csv');
});

test('exports carry both spellings of the aliased tickers, as the earlier apps did', () => {
  const r = (symbol: string) => ({ symbol, name: '', kind: 'stock' as const, accounts: [] });
  expect(exportTickers([r('BRKB'), r('TTE'), r('AAA'), r('BRK.B'), r('C/D')])).toEqual(['BRKB', 'NYSE:BRK.B', 'TTE', 'NYSE:TTE', 'AAA', 'C.D']);
});
