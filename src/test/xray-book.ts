/// <reference lib="esnext" />
// A made-up book for the X-ray tests: one stock, three funds (one of no brand), cash and a pending line, and the published
// holdings of the funds as the feed keeps them
import type { Account, Dataset, Position } from '../shared/model';
import { holdingRow, type FundStatus, type HoldingRow } from '../viewer/app/look-through';
import type { FundState, LookState } from '../viewer/app/look-through-feed';
import { stocksSector } from '../viewer/app/sector-names';

export const IT = stocksSector('Technology');
export const HC = stocksSector('Healthcare');
export const demo: Account = { number: 'X00001111', name: 'Demo', group: 'Investment', type: 'Brokerage', asOf: '2026-12-01T00:00:00Z' };
export const pos = (symbol: string, currentValue: number, extra: Partial<Position> = {}): Position => ({ account: demo.number, kind: 'position', symbol, description: `Demo ${symbol}`, fields: {}, currentValue, ...extra });
export const etf = (symbol: string, value: number): Position => pos(symbol, value, { securityType: 'Exchange Traded' });
export const AAAA = pos('AAAA', 1000, { securityType: 'Equity', sector: 'Information technology', cusip: '111111118' });
export const CASH = pos('CASH', 500, { kind: 'core' });
export const book = (...positions: Position[]): Dataset => ({ version: 1, builtAt: 't', asOf: null, accounts: [demo], positions, history: {} }) as unknown as Dataset;
export const POSITIONS = [AAAA, etf('FNDA', 2000), etf('FNDB', 1000), etf('FNDC', 500), CASH, pos('', 999, { kind: 'pending' })];

export const sec = (Name: string, Ticker: string, Identifier: string, weight: number, extra: Record<string, string> = {}): HoldingRow => holdingRow({ Name, Ticker, Identifier, ...extra }, weight, 'security');
export const cash = (weight: number): HoldingRow => holdingRow({ Name: 'Cash' }, weight, 'cash');
export const fund = (symbol: string, status: FundStatus, ...rows: HoldingRow[]): FundState => ({ symbol, status, asOf: '2026-12-14', rows, repo: null, loadedAt: Date.now() });
export const FUNDS = [
  fund('FNDA', 'ok', sec('ALPHA DEMO INC', 'AAAA', '111111118', 50), sec('BETA DEMO', 'BBBB', '222222101', 30), sec('BETA DEMO', 'BBBC', '222222200', 10), cash(10)),
  fund('FNDB', 'ok', sec('ALPHA CLASS A', 'AAAA', '', 40), sec('GAMMA', 'CCCC', '', 35), cash(5)),
  fund('FNDC', 'no-brand'),
];
export const look = (funds: FundState[] = FUNDS, extra: Partial<LookState> = {}): LookState => ({
  loadedAt: Date.now(), asked: funds.map((f) => f.symbol), funds: Object.fromEntries(funds.map((f) => [f.symbol, f])), sectors: { AAAA: 'Technology', BBBB: 'Healthcare' }, fundTickers: [], ...extra,
});
