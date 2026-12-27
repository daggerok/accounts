/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fakeSheets } from './fake-sheets';
import { setRetrySleep } from './client';
import { afterRead, seedCloses, seedRealized, seedTxns, setsToSeed } from './seed';
import type { SetData } from './sync';
import { DATASET_VERSION, emptyDataset, type Account, type Dataset, type Position } from '../model';
import type { Txn, TxnStore } from '../transactions';
import type { RealizedAccount, RealizedStore } from '../realized';
import { fillStores, setsAfterRead, writeKept, type KeptPrints } from '../../userscript/sheets-gm';

// made-up accounts and amounts only (public repo): A1 is no longer listed by Fidelity, B1 is
const AT = '2026-12-01T15:00:00.000Z';
const account = (number: string, balance: number): Account => ({ number, name: `Demo ${number}`, group: 'Investment', type: 'Brokerage', balance, asOf: AT }) as Account;
const position = (acct: string, symbol: string): Position => ({ account: acct, kind: 'position', symbol, name: symbol, quantity: 1, value: 10, fields: {} }) as unknown as Position;
const flow = { start: '2026-01-01', end: '2026-12-01', begin: 1, endBalance: 2, deposits: 0, withdrawals: 0, dividends: 0, interest: 0, fees: 0, market: 0, gain: 1 };
const tax = (n: number) => ({ asOf: '2026-12-01', boxes: { '1099-DIV 1A': n }, shortTerm: null, longTerm: null });
const dataset = (numbers: string[], years: string[]): Dataset => ({
  ...emptyDataset(AT), version: DATASET_VERSION,
  accounts: numbers.map((n) => account(n, 100)), positions: numbers.map((n) => position(n, `SYM${n}`)),
  performance: { asOf: '2026-12-01', accounts: Object.fromEntries(numbers.map((n) => [n, { YTD: flow }])) } as unknown as Dataset['performance'],
  taxSummary: { years: Object.fromEntries(years.map((y) => [y, Object.fromEntries(numbers.map((n) => [n, tax(5)]))])) },
});
const txn = (acct: string, date: string, desc = 'MADE UP'): Txn => ({ account: acct, date, mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'DEMO', qty: 0, net: 1, desc, cancelled: false });
const txns = (rows: Txn[], synced: Record<string, string>): TxnStore => ({ version: 1, at: AT, synced, rows });
const sold = (lots: boolean): RealizedAccount => {
  const p = { symbol: 'DEMO', description: 'DEMO CO', cusip: '000000001', cost: 10, proceeds: 15, shortTerm: 5, longTerm: 0, total: 5 };
  return { shortTerm: 5, longTerm: 0, total: 5, washShort: 0, washLong: 0, positions: [lots ? { ...p, lots: [{ acquired: '2023-01-03', sold: '2023-02-03', quantity: 1, cost: 10, proceeds: 15, gain: 5, term: 'short' as const }] } : p] };
};
const realized = (years: Record<string, string[]>, lots = true): RealizedStore => ({ version: 1, at: AT, years: Object.fromEntries(Object.keys(years).map((y) => [y, Object.fromEntries(years[y]!.map((n) => [n, sold(lots)]))])) });
const closes = (symbols: string[]) => ({ version: 1 as const, at: AT, asked: {}, symbols: Object.fromEntries(symbols.map((s) => [s, { from: '2026-11-30', asOf: '2026-12-01', days: [0, 1], closes: [1, 2] }])) });

const g = { token: 't', expiresAt: Date.now() + 3600_000, spreadsheetId: 'book' };
// one browser's script: its stores, its prints, and a write as the Fidelity tab does it (portfolio.ts)
function browser(f: ReturnType<typeof fakeSheets>, start: SetData) {
  let data = start;
  let kept: KeptPrints | null = null;
  return {
    data: () => data,
    put: (d: SetData) => { data = d; },
    save: async (sets = setsAfterRead(true)) => {
      await fillStores(sets, kept, g, f.fetch, { get: () => data, set: (d) => { data = d; } });
      return writeKept(sets, data, g, f.fetch, { get: () => kept, set: (k) => { kept = k; } });
    },
  };
}
const full: SetData = {
  ds: dataset(['A1', 'B1'], ['2024', '2026']),
  store: txns([txn('B1', '2022-05-02'), txn('A1', '2023-03-01'), txn('B1', '2026-11-20')], { A1: '2026-06-01', B1: '2026-12-01' }),
  closes: closes(['DEMO', 'GONE']),
  realized: realized({ 2023: ['A1', 'B1'], 2026: ['A1', 'B1'] }),
};
// what a fresh store holds after its first reads: Fidelity lists B1 alone, gives 3 years and the last tax years
const fresh = (): SetData => ({ ds: dataset(['B1'], ['2026']), store: txns([txn('B1', '2026-11-20'), txn('B1', '2026-12-02')], { B1: '2026-12-02' }), closes: closes(['DEMO']), realized: realized({ 2026: ['B1'] }, false), payouts: { version: 1, at: 't', symbols: { DEMO: [{ exDate: '2026-11-24', payDate: '2026-12-04', amount: 1, type: 'Regular' }] }, read: {}, tried: {} } });
const rowsOf = (f: ReturnType<typeof fakeSheets>, tab: string): unknown[][] => f.tabs[tab]!.values.slice(1).filter((r) => r && r.length && r[0] !== '');
const col = (f: ReturnType<typeof fakeSheets>, tab: string, ...at: number[]): string[] => rowsOf(f, tab).map((r) => at.map((i) => r[i]).join('|')).sort();

beforeAll(() => setRetrySleep(async () => {}));
afterAll(() => setRetrySleep());

test('a fresh store writes to a full sheet: the rows only the sheet has stay', async () => {
  const f = fakeSheets();
  await browser(f, full).save();
  const b = browser(f, fresh());
  await b.save();
  expect(col(f, 'fidelity_accounts', 0)).toEqual(['A1', 'B1']);
  expect(col(f, 'fidelity_positions', 0)).toEqual(['A1', 'B1']);
  expect(col(f, 'fidelity_performance', 0)).toEqual(['A1', 'B1']);
  expect(new Set(col(f, 'fidelity_tax_summary', 0, 1))).toEqual(new Set(['A1|2024', 'A1|2026', 'B1|2024', 'B1|2026']));
  // the shared row of B1 is there once, its new one and the one older than the first read too
  expect(col(f, 'fidelity_transactions', 0, 1)).toEqual(['A1|2023-03-01', 'B1|2022-05-02', 'B1|2026-11-20', 'B1|2026-12-02']);
  expect(col(f, 'fidelity_transactions_synced', 0, 1)).toEqual(['A1|2026-06-01', 'B1|2026-12-02']);
  expect(col(f, 'fidelity_price_closes', 0)).toEqual(['DEMO', 'GONE']);
  expect(col(f, 'fidelity_dividend_history', 0)).toEqual(['DEMO']);
  expect(new Set(col(f, 'fidelity_closed_positions', 0, 1))).toEqual(new Set(['2023|A1', '2023|B1', '2026|A1', '2026|B1']));
  expect(col(f, 'fidelity_closed_lots', 0, 1)).toEqual(['2023|A1', '2023|B1', '2026|A1', '2026|B1']);
  // the daily jobs are due at once, the filled numbers do not count as read now
  expect(b.data().ds!.performanceAt).toBeUndefined();
});

test('the first quiet read of a fresh store writes two sets: the other tabs are filled when their turn comes', async () => {
  const f = fakeSheets();
  await browser(f, full).save();
  const b = browser(f, { ds: dataset(['B1'], []), store: null, closes: null, realized: null });
  await b.save(setsAfterRead(false));
  expect(col(f, 'fidelity_accounts', 0)).toEqual(['A1', 'B1']);
  expect(b.data().store).toBeNull();
  await b.save();
  expect(rowsOf(f, 'fidelity_transactions').length).toBe(3);
  expect(b.data().store!.synced).toEqual({ A1: '2026-06-01', B1: '2026-12-01' });
});

test('a sheet that cannot be read is not written', async () => {
  const f = fakeSheets();
  await browser(f, full).save();
  const before = JSON.stringify(f.tabs);
  const b = browser(f, fresh());
  const calls = f.calls.length;
  // every read of this run is refused
  for (let i = 0; i < 20; i++) f.failures.push({ when: (c) => c.method === 'GET', status: 403 });
  await expect(b.save()).rejects.toThrow();
  expect(JSON.stringify(f.tabs)).toBe(before);
  expect(f.calls.slice(calls).every((c) => c.method === 'GET')).toBe(true);
  expect(b.data()).toEqual(fresh());
});

test('a new empty spreadsheet gets the store as it is, and a store that wrote it once never reads it back', async () => {
  const f = fakeSheets();
  const b = browser(f, fresh());
  await b.save();
  expect(b.data()).toEqual(fresh());
  expect(col(f, 'fidelity_accounts', 0)).toEqual(['B1']);
  const calls = f.calls.length;
  await b.save();
  expect(f.calls.slice(calls).some((c) => /values/.test(c.url) && c.method === 'GET')).toBe(false);
  expect(setsToSeed(['summary', 'betas', 'realized'], { summary: 'x' })).toEqual(['realized']);
});

test('nothing read from Fidelity yet: the accounts of the sheet stay as they are', async () => {
  const f = fakeSheets();
  await browser(f, full).save();
  const before = JSON.stringify(f.tabs.fidelity_accounts);
  const b = browser(f, { ds: null, store: null, closes: null, realized: null });
  await b.save();
  expect(b.data().ds).toBeNull();
  expect(JSON.stringify(f.tabs.fidelity_accounts)).toBe(before);
});

test('transactions: rows on the edge of the first read stay once, a pending row of the sheet does not come back', () => {
  // the read began on 2024-01-01 and brought a fee dated days before it
  const mine = txns([txn('B1', '2023-12-28', 'FEE'), txn('B1', '2024-01-01'), txn('B1', '2024-03-01')], { B1: '2024-03-02' });
  const old = txns([txn('B1', '2023-12-28', 'FEE'), txn('B1', '2023-12-30', 'OLDER'), txn('B1', '2024-01-01'), txn('B1', '2024-01-02', 'PENDING PAYMENT'), txn('B1', '2024-02-20', 'CORRECTED SINCE')], { B1: '2024-02-21' });
  const got = seedTxns(mine, old)!;
  expect(got.rows.map((r) => `${r.date} ${r.desc}`)).toEqual(['2023-12-28 FEE', '2023-12-30 OLDER', '2024-01-01 MADE UP', '2024-03-01 MADE UP']);
  expect(got.synced).toEqual({ B1: '2024-03-02' });
  // a second fill adds nothing
  expect(seedTxns(got, old)).toBe(got);
});

test('a long read that ends after the store was filled keeps the filled rows', () => {
  const before = null;
  const now = full.store;
  const read = fresh().store!;
  expect(afterRead(read, before, before, seedTxns)).toBe(read);
  expect(afterRead(read, before, now, seedTxns).rows.map((r) => `${r.account} ${r.date}`)).toEqual(['B1 2022-05-02', 'A1 2023-03-01', 'B1 2026-11-20', 'B1 2026-12-02']);
  expect(Object.keys(afterRead(fresh().realized!, null, full.realized!, seedRealized).years)).toEqual(['2023', '2026']);
  expect(Object.keys(afterRead(fresh().closes!, null, full.closes!, seedCloses).symbols).sort()).toEqual(['DEMO', 'GONE']);
});
