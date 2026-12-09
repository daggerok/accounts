/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { nyDate } from '../shared/transactions';
import { pagePost } from './history-sync';
import { EMPTY_STORE, FIELDS, PARSER, lastTxnsRead, needRefill, parserBehind, readTransactions, refill, refilled, sameTxns, startDay } from './transactions-sync';
import { parseTxnStore, type Txn, type TxnStore } from '../shared/transactions';
import { TRANSACTIONS_ANSWERS } from '../shared/fixtures/recorded';

const accounts = [{ number: 'X1', name: 'A', group: 'G', asOf: 't' }, { number: 'X2', name: 'B', group: 'G', asOf: 't' }];
type Body = { filter: { accounts: Array<{ acctNum: string }>; searchCriteriaDetail: { txnFromDate: number; txnToDate: number } } };

test('start day: the first daily value, else a fixed day; later 10 days before the last read', () => {
  expect(startDay('X1', EMPTY_STORE, { X1: [{ date: '2026-03-02', value: 1 }] })).toBe('2026-03-02');
  expect(startDay('X2', EMPTY_STORE, undefined)).toBe('2024-01-01');
  expect(startDay('X1', { ...EMPTY_STORE, synced: { X1: '2026-11-24' } }, undefined)).toBe('2026-11-14');
  // a recent read (👀 in the session): yesterday and today only; a never read account still starts at its beginning
  expect(startDay('X1', { ...EMPTY_STORE, synced: { X1: '2026-11-24' } }, undefined, 1)).toBe('2026-11-23');
  expect(startDay('X2', EMPTY_STORE, undefined, 1)).toBe('2024-01-01');
});

test('reads month by month, splits a full window, keeps a failed account for tomorrow', async () => {
  const asked: string[] = [];
  const post = async (_url: string, body: unknown) => {
    const b = body as Body;
    const acct = b.filter.accounts[0]!.acctNum;
    const from = nyDate(b.filter.searchCriteriaDetail.txnFromDate);
    const to = nyDate(b.filter.searchCriteriaDetail.txnToDate);
    asked.push(`${acct} ${from}..${to}`);
    if (acct === 'X2') throw new Error('HTTP 500');
    // November 1-30 as one window is "too full", its halves are fine
    const n = from === '2026-11-01' && to === '2026-11-24' ? 1500 : 1;
    return { data: { transactions: Array.from({ length: n }, () => ({ acctNum: acct, date: b.filter.searchCriteriaDetail.txnToDate, amtDetail: { net: 1 }, catDetail: { txnCatCode: 'DV' }, brokerageDetail: { additionalDetail: { depositWithdrawalCode: 'D' } } })) } };
  };
  const { store, failed, reasons } = await readTransactions(accounts, EMPTY_STORE, { X1: [{ date: '2026-10-20', value: 1 }] }, '2026-11-24', post, undefined, 0);
  expect(asked.filter((a) => a.startsWith('X1'))).toEqual(['X1 2026-10-20..2026-10-31', 'X1 2026-11-01..2026-11-24', 'X1 2026-11-01..2026-11-12', 'X1 2026-11-13..2026-11-24']);
  expect(failed).toEqual(['X2']);
  expect(reasons).toEqual({ X2: 'HTTP 500' }); // the reason is kept for the notice
  expect(asked.filter((a) => a.startsWith('X2'))).toHaveLength(2); // read once more before it counts as failed
  expect(store.synced).toEqual({ X1: '2026-11-24' });
  expect(store.rows).toHaveLength(3); // one per final window
});

test('an account whose rows lack the later fields is read once more from its first day', () => {
  const acct = (number: string) => ({ number, name: number, group: 'Investment' });
  const store = { ...EMPTY_STORE, synced: { X1: '2026-11-24', X2: '2026-11-24', R9: '2026-11-20' } };
  const again = needRefill([acct('X1'), acct('X2')], { X2: FIELDS });
  expect(again.map((a) => a.number)).toEqual(['X1']);
  expect(needRefill([acct('X1')], null).length).toBe(1);
  expect(needRefill([acct('X1')], { X1: 'older' }).length).toBe(1);
  // X1 starts over, X2 and the account of another login keep how far they were read
  expect(refill(store, again).synced).toEqual({ X2: '2026-11-24', R9: '2026-11-20' });
  expect(startDay('X1', refill(store, again), { X1: [{ date: '2026-03-02', value: 1 }] })).toBe('2026-03-02');
  expect(refill(store, [])).toBe(store);
  // done only for the accounts that did not fail
  expect(refilled({ X2: FIELDS, junk: 1 }, [acct('X1'), acct('X3')], ['X3'])).toEqual({ X2: FIELDS, X1: FIELDS });
});

test('the page POST allows only its listed reads', async () => {
  await expect(pagePost('/ftgw/digital/trade/api/order', {})).rejects.toThrow('not allowed');
  await expect(pagePost('/ftgw/digital/activityapi/api/v1/transactions/history/../order', {})).rejects.toThrow('not allowed');
});

test('a read that changed nothing is told apart from one that did (the store is then not stored again)', () => {
  const r = { account: 'X1', date: '2026-11-20', mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'AAAA', qty: 0, net: 1.25, desc: 'MADE UP', cancelled: false };
  const stored: TxnStore = { version: 1, at: '2026-11-24T15:00:00.000Z', synced: { X1: '2026-11-24', X2: '2026-11-24' }, rows: [r, { ...r, account: 'X2' }] };
  // the same content read again later: a new time and new objects, nothing else
  const again = parseTxnStore(JSON.stringify({ ...stored, at: '2026-11-24T15:10:00.000Z' }))!;
  expect(sameTxns(stored, again)).toBe(true);
  expect(sameTxns(stored, { ...again, rows: again.rows.concat([{ ...r, net: 2 }]) })).toBe(false);
  expect(sameTxns(stored, { ...again, rows: [again.rows[0]!, { ...again.rows[1]!, cancelled: true }] })).toBe(false);
  expect(sameTxns(stored, { ...again, synced: { X1: '2026-11-24', X2: '2026-11-25' } })).toBe(false);
  expect(sameTxns(stored, { ...again, synced: { X2: '2026-11-24', X1: '2026-11-24' } })).toBe(false); // another order: another JSON
  const { cancelled: _c, ...noFlag } = again.rows[0]!;
  expect(sameTxns(stored, { ...again, rows: [noFlag as typeof r, again.rows[1]!] })).toBe(false);
});

test('the time of the last read: the store\'s own or a later check that changed nothing', () => {
  const store: TxnStore = { ...EMPTY_STORE, at: '2026-11-24T15:00:00.000Z' };
  expect(lastTxnsRead(store, null)).toBe('2026-11-24T15:00:00.000Z');
  expect(lastTxnsRead(store, '2026-11-24T15:10:00.000Z')).toBe('2026-11-24T15:10:00.000Z');
  expect(lastTxnsRead(store, '2026-11-24T14:00:00.000Z')).toBe('2026-11-24T15:00:00.000Z');
  expect(lastTxnsRead(store, 'garbage')).toBe('2026-11-24T15:00:00.000Z');
  expect(lastTxnsRead(null, null)).toBe('');
  expect(lastTxnsRead({ ...store, at: '' }, '2026-11-24T15:10:00.000Z')).toBe('2026-11-24T15:10:00.000Z');
});

test('a row dated ahead of today (a pending payment) is replaced by each read, never listed twice', async () => {
  const pending = (date: string): Txn => ({ account: 'X1', date, mnemonic: 'FRN', cat: 'DV', sub: 'OC', dir: 'D', symbol: 'AAAA', qty: 0, net: 0, desc: 'DIV OF $0.08 PENDING REINVESTMENT', cancelled: false });
  const old: Txn = { ...pending('2026-10-01'), mnemonic: 'DIV', desc: 'old' };
  const stored = { version: 1 as const, at: '', synced: { X1: '2026-11-24' }, rows: [old, pending('2026-11-27')] };
  // Fidelity still lists the pending row: the read brings it again
  const nov27 = Math.floor(Date.parse('2026-11-27T17:00:00Z') / 1000);
  const post = async () => ({ data: { transactions: [{ acctNum: 'X1', dateDetail: { tradedDate: nov27 - 3 * 86400, postedDate: nov27 }, catDetail: { txnCatCode: 'DV', txnSubCatCode: 'OC' }, brokerageDetail: { additionalDetail: { mnemonic: 'FRN', depositWithdrawalCode: 'D' } }, securityDetail: { symbol: 'AAAA' }, quantity: '0', amtDetail: { net: 0 }, description: 'DIV OF $0.08 PENDING REINVESTMENT as of 2026-11-24 DEMO (AAAA) (Cash)' }] } });
  const { store } = await readTransactions([accounts[0]!], stored, undefined, '2026-11-25', post);
  expect(store.rows.map((r) => `${r.date} ${r.mnemonic}`)).toEqual(['2026-10-01 DIV', '2026-11-27 FRN']);
  // once it is paid, Fidelity stops listing it and it goes
  const paid = async () => ({ data: { transactions: [] } });
  expect((await readTransactions([accounts[0]!], store, undefined, '2026-11-28', paid)).store.rows.map((r) => r.date)).toEqual(['2026-10-01']);
});

test('an account that fails once and then answers is not a failure', async () => {
  let calls = 0;
  const post = async (_url: string, body: unknown) => {
    const b = body as Body;
    if (++calls === 1) throw new Error('HTTP 503');
    return { data: { transactions: [{ acctNum: b.filter.accounts[0]!.acctNum, date: b.filter.searchCriteriaDetail.txnToDate, amtDetail: { net: 1 }, catDetail: { txnCatCode: 'DV' }, brokerageDetail: { additionalDetail: { depositWithdrawalCode: 'D' } } }] } };
  };
  const { failed, reasons, store } = await readTransactions([accounts[0]!], EMPTY_STORE, { X1: [{ date: '2026-11-20', value: 1 }] }, '2026-11-24', post, undefined, 0);
  expect(failed).toEqual([]);
  expect(reasons).toEqual({});
  expect(store.synced).toEqual({ X1: '2026-11-24' });
});

test('rows read by an older parser get a full read at once (owner 2026-12-05: "updated - same")', () => {
  expect(parserBehind(null)).toBe(true); // stored before the version was kept: 0.1.97 and earlier
  expect(parserBehind(PARSER - 1)).toBe(true);
  expect(parserBehind('2')).toBe(true); // not a number: read again
  expect(parserBehind(PARSER)).toBe(false);
  expect(parserBehind(PARSER + 1)).toBe(false); // a newer script wrote it, nothing to redo here
});

const row = (date: string, over: Partial<Txn> = {}): Txn => ({ account: 'X1', date, mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'AAA', qty: 0, net: 1.5, desc: 'DIVIDEND', cancelled: false, ...over });
const answer = (rows: unknown[]) => async () => ({ data: { transactions: rows } });

test('an empty answer where rows were stored keeps the rows and the synced day', async () => {
  const stored: TxnStore = { version: 1, at: 't', synced: { X1: '2026-11-20' }, rows: [row('2026-11-12'), row('2026-11-15'), row('2026-11-18')] };
  // the recorded empty answer (review FT13)
  const r = await readTransactions([accounts[0]!], stored, undefined, '2026-11-24', async () => TRANSACTIONS_ANSWERS.empty, undefined, 0);
  expect(r.failed).toEqual(['X1']);
  expect(r.reasons['X1']).toContain('empty answer where 3 rows were stored');
  expect(r.store.rows).toEqual(stored.rows);
  expect(r.store.synced).toEqual({ X1: '2026-11-20' });
});

test('an empty answer is fine for a new account and for a quiet one', async () => {
  const fresh = await readTransactions([accounts[0]!], EMPTY_STORE, undefined, '2026-11-24', answer([]), undefined, 0);
  expect(fresh.failed).toEqual([]);
  expect(fresh.store.synced).toEqual({ X1: '2026-11-24' });
  // rows only before the window (synced 2026-11-20 -> window starts 2026-11-10)
  const quiet: TxnStore = { version: 1, at: 't', synced: { X1: '2026-11-20' }, rows: [row('2026-09-01')] };
  const r = await readTransactions([accounts[0]!], quiet, undefined, '2026-11-24', answer([]), undefined, 0);
  expect(r.failed).toEqual([]);
  expect(r.store.synced).toEqual({ X1: '2026-11-24' });
});

test('five or more rows with no amount at all are a renamed field, not a quiet account', async () => {
  const raw = Array.from({ length: 5 }, () => ({ acctNum: 'X1', date: 1, amtDetail: {}, catDetail: { txnCatCode: 'DV' }, brokerageDetail: { additionalDetail: { depositWithdrawalCode: 'D' } } }));
  const r = await readTransactions([accounts[0]!], EMPTY_STORE, undefined, '2026-11-24', answer(raw), undefined, 0);
  expect(r.failed).toEqual(['X1']);
  expect(r.reasons['X1']).toContain('amounts are gone');
  expect(r.store.rows).toEqual([]);
});

test('a recorded month read over stored rows: the window is replaced, nothing doubled, the account is synced (review FT13)', async () => {
  const acct = { number: 'X10000001', name: 'Joint', group: 'G', asOf: 't' };
  const old = (date: string): Txn => ({ ...row(date), account: 'X10000001' });
  const stored: TxnStore = { version: 1, at: 't', synced: { X10000001: '2026-11-20' }, rows: [old('2026-09-15'), old('2026-11-12'), old('2026-11-27')] };
  // every window asks the same recorded answer; the read keeps the rows inside each window it asked
  const r = await readTransactions([acct], stored, undefined, '2026-11-30', async () => TRANSACTIONS_ANSWERS.window, undefined, 0);
  expect(r.failed).toEqual([]);
  expect(r.store.synced.X10000001).toBe('2026-11-30');
  const keys = r.store.rows.map((t) => `${t.date} ${t.mnemonic}`);
  // the row before the window stays, the stored ones inside it are replaced by the answer, the intraday copy is not there
  expect(keys).toContain('2026-09-15 DIV');
  expect(keys.filter((k) => k === '2026-11-27 DIV')).toHaveLength(1);
  expect(keys).not.toContain('2026-11-12 DIV');
  expect(new Set(keys).size).toBe(keys.length);
});
