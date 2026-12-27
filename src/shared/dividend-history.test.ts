/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { dividendSymbols, dividendsToRead, fromCells, mergeDividends, parseDividendHistory, parseDividendStore, parseToken, rowsPaidOn, toCells, type DividendRow, type DividendStore } from './dividend-history';
import { dividendRows, dividendsFromRows, fingerprint, readSets } from './sheets/sync';
import { DIVIDEND_HISTORY } from './sheets/tabs';
import { seedDividends } from './sheets/seed';
import type { Position } from './model';
import type { Txn } from './transactions';

const row = (payDate: string, amount: number, type = 'Regular', exDate = ''): DividendRow => ({ exDate, payDate, amount, type });
const answer = (history: unknown, more: object = {}) => ({ dividends: [{ symbol: 'DEMO', paysDividends: true, message: null, history, ...more }] });
const raw = (amt: unknown, pmtDate: string, typeDes: unknown = 'Regular', exDate = 'Nov-02-2026') => ({ amt, pmtDate, typeDes, exDate, currency: 'USD', announcementDate: 'Oct-10-2026' });
const tx = (p: Partial<Txn>): Txn => ({ account: 'X00001111', date: '2026-12-10', mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'DEMO', qty: 0, net: 10, desc: 'DIVIDEND RECEIVED', cancelled: false, ...p });
const pos = (symbol: string, kind: Position['kind'] = 'position'): Position => ({ account: 'X00001111', kind, symbol, description: '', fields: {} });
const store = (p: Partial<DividendStore>): DividendStore => ({ version: 1, at: '2026-12-20T12:00:00.000Z', symbols: {}, read: {}, tried: {}, ...p });

test('the answer: rows newest first, any type word kept, a row with no pay date or amount left out', () => {
  const r = parseDividendHistory(answer([raw('1.00', 'Dec-01-2026'), raw('10.00', 'Dec-04-2026', 'Special'), raw('0.50', '--'), raw('x', 'Dec-05-2026'), raw('2', 'Sep-01-2026', 'Liquidating')]), 'DEMO');
  expect(r.problems).toEqual([]);
  expect(r.rows).toEqual([row('2026-12-04', 10, 'Special', '2026-11-02'), row('2026-12-01', 1, 'Regular', '2026-11-02'), row('2026-09-01', 2, 'Liquidating', '2026-11-02')]);
});

test('no dividends is an empty answer, another shape is a problem', () => {
  expect(parseDividendHistory(answer(null, { paysDividends: false }), 'DEMO')).toEqual({ rows: [], problems: [] });
  expect(parseDividendHistory({ dividends: [] }, 'DEMO').rows).toEqual([]);
  [{}, null, { dividends: 'x' }, answer({}), answer(undefined), answer([{ amount: 1 }]), { dividends: [{ symbol: 'OTHR', history: [] }] }].forEach((x) => {
    const r = parseDividendHistory(x, 'DEMO');
    expect(r.rows).toBeNull();
    expect(r.problems[0]!.id).toBe('dividend-history-shape');
  });
  expect(parseToken({ csrfToken: 'demo' })).toBe('demo');
  [null, {}, { csrfToken: '' }, { csrfToken: 5 }].forEach((x) => expect(parseToken(x)).toBeNull());
});

test('the rows of a posting: its own pay date, the "as of" day first, else the nearest one up to 5 days before', () => {
  const rows = [row('2026-12-08', 1), row('2026-12-01', 1), row('2026-11-24', 1)];
  expect(rowsPaidOn(rows, '2026-12-01').map((r) => r.payDate)).toEqual(['2026-12-01']);
  expect(rowsPaidOn(rows, '2026-12-08', '2026-12-01').map((r) => r.payDate)).toEqual(['2026-12-01']);
  expect(rowsPaidOn(rows, '2026-12-06').map((r) => r.payDate)).toEqual(['2026-12-01']);
  expect(rowsPaidOn(rows, '2026-12-07')).toEqual([]);
  expect(rowsPaidOn(rows, '2026-11-23')).toEqual([]);
  expect(rowsPaidOn(undefined, '2026-12-01')).toEqual([]);
});

test('which symbols: held or paid, no cash core, no interest, no CUSIP', () => {
  const got = dividendSymbols([tx({}), tx({ symbol: 'SOLD' }), tx({ symbol: 'BANK', mnemonic: 'INT' }), tx({ symbol: 'CASH' }), tx({ symbol: 'BUYS', cat: 'TR', dir: 'W' })], [pos('DEMO*'), pos('HELD'), pos('CASH**', 'core'), pos('91282CAB7')]);
  expect(got.map((x) => [x.symbol, x.posted.length])).toEqual([['DEMO', 1], ['HELD', 0], ['SOLD', 1]]);
});

test('each symbol once a week, never twice a day, sooner only for a posted dividend the rows lack', () => {
  const want = (...dates: string[]) => [{ symbol: 'DEMO', posted: dates.map((date) => ({ date })) }];
  const s = store({ symbols: { DEMO: [row('2026-12-01', 1)] }, read: { DEMO: '2026-12-10' }, tried: { DEMO: '2026-12-10' } });
  expect(dividendsToRead(null, want(), '2026-12-10')).toEqual(['DEMO']);
  expect(dividendsToRead(s, want('2026-12-01'), '2026-12-16')).toEqual([]);
  expect(dividendsToRead(s, want('2026-12-01'), '2026-12-17')).toEqual(['DEMO']);
  expect(dividendsToRead(s, want('2026-12-12'), '2026-12-13')).toEqual(['DEMO']);
  expect(dividendsToRead(s, want('2026-10-01'), '2026-12-13')).toEqual([]); // an old gap was there at the last read already
  expect(dividendsToRead({ ...s, tried: { DEMO: '2026-12-13' } }, want('2026-12-12'), '2026-12-13')).toEqual([]);
  expect(dividendsToRead({ ...s, stopped: '2026-12-17' }, want(), '2026-12-17')).toEqual([]);
  expect(dividendsToRead({ ...s, stopped: '2026-12-17' }, want(), '2026-12-18')).toEqual(['DEMO']);
});

test('older stored rows stay, an empty answer drops nothing', () => {
  expect(mergeDividends([row('2026-12-01', 9), row('2016-01-01', 1)], [row('2026-12-01', 1)])).toEqual([row('2026-12-01', 1), row('2016-01-01', 1)]);
  expect(mergeDividends([row('2026-12-01', 9)], [])).toEqual([row('2026-12-01', 9)]);
});

test('the sheet tab: compact cells there and back, the print ignores the read days, a missing tab reads as empty', async () => {
  const symbols = { DEMO: [row('2026-12-04', 10, 'Special', '2026-11-24'), row('2026-12-01', 1)] };
  const s = store({ symbols, read: { DEMO: '2026-12-10' } });
  expect(DIVIDEND_HISTORY.columns).toEqual(['symbol_name', 'dividends']);
  expect(dividendsFromRows(dividendRows(s))).toEqual(symbols);
  expect(toCells(symbols.DEMO)[0]).toEqual(['2026-11-24', '2026-12-04', 10, 'Special']);
  expect(fromCells([['', 'x', 1, 'Regular'], ['', '2026-01-01', '1', 'Regular'], 5])).toEqual([]);
  const print = fingerprint('payouts', { ds: null, store: null, payouts: s });
  expect(print).not.toBeNull();
  expect(fingerprint('payouts', { ds: null, store: null, payouts: { ...s, at: 'later', read: {} } })).toBe(print);
  expect(fingerprint('payouts', { ds: null, store: null, payouts: store({}) })).toBeNull();
  expect(await readSets({ readMany: async (specs: readonly unknown[]) => specs.map(() => []) } as never, ['payouts'])).toEqual({ payouts: [] });
  const long = store({ symbols: { DEMO: Array.from({ length: 2000 }, () => row('2026-12-01', 1.2345)) } });
  expect(JSON.stringify(dividendRows(long)[0]!.dividends).length).toBeLessThanOrEqual(45_000);
});

test('the stored copy is checked and read back the same; the sheet fills only the missing tickers', () => {
  const s = store({ symbols: { DEMO: [row('2026-12-01', 1)] }, read: { DEMO: '2026-12-10' }, tried: { DEMO: '2026-12-10' }, stopped: '2026-12-11' });
  expect(parseDividendStore(JSON.stringify(s))).toEqual(s);
  ['', 'x', '{}', JSON.stringify({ ...s, version: 2 })].forEach((x) => expect(parseDividendStore(x)).toBeNull());
  const old = store({ symbols: { DEMO: [row('2020-01-01', 5)], OLDD: [row('2020-01-01', 5)] } });
  expect(Object.keys(seedDividends(s, old)!.symbols)).toEqual(['DEMO', 'OLDD']);
  expect(seedDividends(s, old)!.symbols.DEMO).toEqual(s.symbols.DEMO!);
  expect(seedDividends(null, old)).toBe(old);
});
