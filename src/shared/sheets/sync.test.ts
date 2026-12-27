/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { ROWS, SIDEBAR } from '../fixtures/grid';
import { buildDataset } from '../parse';
import { mergeDatasets } from '../model';
import { SheetsClient, SheetsError } from './client';
import { fakeSheets } from './fake-sheets';
import { CLOSES_CELL_CHARS, DATA_SETS, SET_TABS, balanceRows, closeRows, closesFromRows, betaRows, betasFromRows, rangeRows, rangesFromRows, candleRows, candlesFromRows, changedSets, readSets, datasetFromTabs, dayOf, fingerprint, parseSignal, positionRows, pushPositions, pushWorkforce, syncedRows, txnStoreFromTabs } from './sync';
import { ACCOUNTS, ADP_BALANCES, ADP_DAILY, ADP_TRANSACTIONS, BALANCES, BETAS, POSITIONS, PRICE_CANDLES, PRICE_CLOSES, PRICE_RANGES, TAB_NAMES, TAX_SUMMARY, TRANSACTIONS, TXN_SYNCED, WORKFORCE_DEDUCTIONS, WORKFORCE_STATEMENTS } from './tabs';
import { sheetFields } from '../position-fields';
import { addDays } from '../dates';
import { taxSummaryRows, type TaxSummary } from '../tax-summary';
import type { TxnStore } from '../transactions';
import { mergeRealized, parseClosedPositions, realizedFromRows } from '../realized';
import { CLOSED_POSITIONS } from '../fixtures/closed-positions';
import { REALIZED_STORE } from '../fixtures/realized-store';
import { SIX, SIX_STORE } from '../fixtures/pay-six';

const ds = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: 'As of Nov-20-2026 4:01 p.m. ET', builtAt: '2026-11-21T02:00:00.000Z' });

test('the day of the numbers comes from the page, else from the read', () => {
  expect(dayOf(ds)).toBe('2026-11-20');
  // no label: the New York day of the read (02:00Z is still the evening before there)
  expect(dayOf({ ...ds, asOf: null })).toBe('2026-11-20');
  expect(dayOf({ ...ds, asOf: null, builtAt: '2026-12-09T01:30:00.000Z' })).toBe('2026-12-08');
});

test('positions go to fidelity_positions only: the unused wide fidelity_positions_all is no longer written', async () => {
  // owner 2026-12-08: "if we are no using it why we writing it?"; the tab stays in the spreadsheet, nothing touches it
  const fake = fakeSheets();
  const c = new SheetsClient({ fetch: fake.fetch, getToken: async () => 'tok', spreadsheetId: 'sheet' });
  const lines: string[] = [];
  await pushPositions(c, ds, (l) => lines.push(l));
  expect(Object.keys(fake.tabs)).toEqual([POSITIONS.name]);
  expect(fake.calls.some((x) => decodeURIComponent(x.url).includes('fidelity_positions_all'))).toBe(false);
  expect(lines).toEqual([`${POSITIONS.name}: ${ds.positions.length} rows`]);
  expect(SET_TABS.positions).toEqual([POSITIONS.name]);
  expect(TAB_NAMES).not.toContain('fidelity_positions_all');
});

test('rows of the fidelity_* tabs round-trip and keep account numbers as text', () => {
  // a tab name starts with its source: fidelity_, adp_mykplan_ (owner 2026-11-30) or adp_workforce_ (2026-12-05)
  TAB_NAMES.forEach((n) => expect(/^(fidelity|adp_mykplan|adp_workforce)_/.test(n)).toBe(true));
  expect(TAB_NAMES).toContain('adp_workforce_pay');
  expect(TAB_NAMES).toContain('adp_workforce_w2');
  expect(TAB_NAMES).toContain('adp_workforce_statements');
  expect(TAB_NAMES).toContain('adp_workforce_deductions');
  expect(ADP_BALANCES.columns).toEqual(['date', 'fund_name', 'quantity', 'price', 'balance']);
  const adp = { date: '2026-10-09', payDate: '2026-10-09', fund: 'DEMO FUND', type: 'Contribution - Employee Roth 401k', kind: 'contribution' as const, source: 'roth' as const, quantity: 2.5, price: 20, net: 50 };
  expect(ADP_TRANSACTIONS.columns).toEqual(['date', 'pay_date', 'fund_name', 'transaction_type', 'category', 'source', 'quantity', 'price', 'net_amount']);
  expect(ADP_TRANSACTIONS.fromRow(ADP_TRANSACTIONS.toRow(adp))).toMatchObject(adp);
  const a = ACCOUNTS.toRow(ds.accounts[1]!);
  expect(a[0]).toBe('200000002');
  expect(ACCOUNTS.fromRow(a)).toMatchObject({ number: '200000002', name: 'ROTH IRA', group: 'Retirement', balance: 800 });
  const rows = positionRows(ds);
  const back = POSITIONS.fromRow(POSITIONS.toRow(rows[1]!))!;
  expect(back).toMatchObject({ account: 'X10000001', symbol: 'AAAA', quantity: 2.5, exDate: '2026-12-12' });
  expect(back.fields.market_cap_text).toBeUndefined(); // not a field the viewer reads: the column marketCapText carries it
  expect(back.marketCapText).toBe('Large cap ($234.93B)');
  expect(POSITIONS.columns[0]).toBe('account_number');
  expect(POSITIONS.columns).toContain('cost_basis_total');
  const b = balanceRows(ds);
  expect(b.map((r) => BALANCES.idOf(r))).toEqual(['2026-11-20|X10000001', '2026-11-20|200000002']);
});

const store: TxnStore = { version: 1, at: '2026-11-24T17:00:00.000Z', synced: { X10000001: '2026-11-24', '200000002': '2026-11-23' }, rows: [
  { account: 'X10000001', date: '2026-11-20', mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'AAAA', qty: 0, net: 1.25, desc: 'DIVIDEND RECEIVED', cancelled: false },
  { account: '200000002', date: '2026-11-21', mnemonic: '', cat: '', sub: '', dir: '', symbol: '', qty: 0, net: -10, desc: '', cancelled: true },
] };

test('transactions round-trip through their two tabs', () => {
  const rows = store.rows.map((r) => TRANSACTIONS.fromRow(TRANSACTIONS.toRow(r))!);
  const synced = syncedRows(store).map((r) => TXN_SYNCED.fromRow(TXN_SYNCED.toRow(r))!);
  expect(txnStoreFromTabs(rows, synced)).toEqual({ ...store, synced: { '200000002': '2026-11-23', X10000001: '2026-11-24' } });
  expect(txnStoreFromTabs([], [])).toBeNull(); // never written
});

test('the sheet sets go into the shown dataset, the rest stays', () => {
  const accounts = ds.accounts.map((a) => ACCOUNTS.fromRow(ACCOUNTS.toRow(a))!);
  const positions = positionRows(ds).map((p) => POSITIONS.fromRow(POSITIONS.toRow(p))!);
  const days = balanceRows(ds).map((b) => BALANCES.fromRow(BALANCES.toRow(b))!);
  const full = datasetFromTabs(null, { accounts, positions, days })!;
  expect(full.builtAt).toBe(ds.builtAt);
  const slimPositions = ds.positions.map((p) => ({ ...p, fields: sheetFields(p.fields) }));
  expect(full.positions).toEqual(slimPositions);
  expect(Object.keys(full.history!).sort()).toEqual(['200000002', 'X10000001']);
  // a later summary only: new accounts and time, positions kept
  const later = accounts.map((a) => ({ ...a, balance: 1, asOf: '2026-11-22T00:00:00.000Z' }));
  const next = datasetFromTabs(full, { accounts: later, days: [] })!;
  expect(next.builtAt).toBe('2026-11-22T00:00:00.000Z');
  expect(next.accounts[0]!.balance).toBe(1);
  expect(next.positions).toEqual(slimPositions);
  expect(next.history).toEqual(full.history); // no days in the sheet: the shown history stays
  expect(datasetFromTabs(null, { accounts: [], positions: [] })).toBeNull();
});

test('only sets newer in fidelity_updates are read again; a signal names known sets only', () => {
  expect(changedSets({ summary: 'b', positions: 'a', transactions: 'a' }, { summary: 'a', positions: 'a' })).toEqual(['summary', 'transactions']);
  expect(changedSets({}, {})).toEqual([]);
  expect(parseSignal(JSON.stringify({ at: 1, sets: ['positions', 'nope'] }))).toEqual({ at: 1, sets: ['positions'] });
  expect(parseSignal(JSON.stringify({ at: 1, sets: ['nope'] }))).toBeNull();
  expect(parseSignal('broken')).toBeNull();
});

test('a set with the same content has the same print, whatever the read time', () => {
  const data = { ds, store };
  const again = { ds: { ...ds, builtAt: 'later', accounts: ds.accounts.map((a) => ({ ...a, asOf: 'later' })) }, store };
  expect(fingerprint('summary', again)).toBe(fingerprint('summary', data)!);
  expect(fingerprint('positions', again)).toBe(fingerprint('positions', data)!);
  const moved = { ds: { ...ds, positions: ds.positions.map((p, i) => (i === 1 ? { ...p, lastPrice: (p.lastPrice ?? 0) + 1 } : p)) }, store };
  expect(fingerprint('positions', moved)).not.toBe(fingerprint('positions', data)!);
  expect(fingerprint('transactions', { ds, store: null })).toBeNull();
  expect(fingerprint('summary', { ds: null, store })).toBeNull();
});


test('betas round-trip through fidelity_betas, go into the shown dataset and print without their day', () => {
  const betas = { AAAA: { beta: 1.25, source: 'stock5y' as const, asOf: '2026-11-25T10:00:00.000Z' }, BBBB: { beta: 0.8, source: 'calcMonthly' as const, months: 36, asOf: '2026-11-25T10:00:00.000Z' } };
  const rows = betaRows(betas).map((r) => BETAS.fromRow(BETAS.toRow(r))!);
  expect(BETAS.columns).toEqual(['symbol_name', 'beta', 'source', 'months', 'as_of']);
  expect(betasFromRows(rows)).toEqual(betas);
  const shown = datasetFromTabs(ds, { betas: rows })!;
  expect(shown.betas).toEqual(betas);
  expect(shown.betasAt).toBe('2026-11-25T10:00:00.000Z');
  expect(shown.positions).toEqual(ds.positions);
  expect(datasetFromTabs(shown, { betas: [] })!.betas).toEqual(betas); // an empty tab keeps the shown betas
  const data = { ds: { ...ds, betas }, store };
  const later = { ds: { ...ds, betas: { AAAA: { ...betas.AAAA, asOf: 'later' }, BBBB: { ...betas.BBBB, asOf: 'later' } } }, store };
  expect(fingerprint('betas', later)).toBe(fingerprint('betas', data)!);
  expect(fingerprint('betas', { ds: { ...ds, betas: { ...betas, AAAA: { ...betas.AAAA, beta: 1.3 } } }, store })).not.toBe(fingerprint('betas', data)!);
  expect(fingerprint('betas', { ds, store })).toBeNull();
  expect(parseSignal(JSON.stringify({ at: 1, sets: ['betas'] }))).toEqual({ at: 1, sets: ['betas'] });
});

// what SheetsClient.readMany gives readSets (client.test.ts checks the batch itself): the tabs in the order asked, a missing one empty
const many = (c: { readRows: <T,>(spec: { name: string }) => Promise<T[]> }) => ({
  readMany: (specs: readonly { name: string }[]): Promise<unknown[][]> => Promise.all(specs.map((spec) => c.readRows(spec).catch((e: unknown): unknown[] => { if ((e as { status?: number }).status === 400) return []; throw e; }))),
});

test('a beta tab not created yet reads as empty', async () => {
  const fake = many({ readRows: async <T,>(spec: { name: string }): Promise<T[]> => { throw new SheetsError(`Google Sheets 400 on read ${spec.name}`, 400); } });
  expect(await readSets(fake, ['betas'])).toEqual({ betas: [] });
});

test('one thing has one name in every tab', () => {
  const { ACCOUNTS: A, POSITIONS: P, BALANCES: B, TRANSACTIONS: T, TXN_SYNCED: S, BETAS: BT, UPDATES: U } = require('./tabs') as typeof import('./tabs');
  // the account and the symbol are named alike wherever they stand
  [A, P, B, T, S].forEach((tab) => expect(tab.columns).toContain('account_number'));
  [A, B].forEach((tab) => expect(tab.columns).toContain('account_name'));
  [P, T, BT].forEach((tab) => expect(tab.columns).toContain('symbol_name'));
  // no short or second name is left
  const all = [A, P, B, T, S, BT, U].reduce<string[]>((x, tab) => x.concat(tab.columns), []);
  ['account', 'number', 'name', 'symbol', 'desc', 'qty', 'cat', 'sub', 'dir', 'net', 'low52', 'high52', 'dist_rate', 'payment_frequency', 'at', 'set', 'kind'].forEach((n) => expect(all).not.toContain(n));
  expect(T.columns).toEqual(['account_number', 'date', 'mnemonic', 'category', 'subcategory', 'direction', 'symbol_name', 'quantity', 'net_amount', 'description', 'cancelled', 'price', 'symbol_cusip', 'qualified', 'as_of_date']);
  // every renamed tab remembers the header it had, the same columns in the same places
  [A, P, B, T, S, BT, U].forEach((tab) => { expect(tab.earlier).toHaveLength(1); expect(tab.earlier![0]).toHaveLength(tab.columns.length); });
  expect(T.earlier![0]).toEqual(['account', 'date', 'mnemonic', 'cat', 'sub', 'dir', 'symbol', 'qty', 'net', 'desc', 'cancelled', 'price', 'cusip', 'qualified', 'traded']);
});

test('investment results round-trip through fidelity_performance and go into the shown dataset', async () => {
  const { perfRows, perfFromRows } = await import('../performance');
  // made-up flows of one account
  const perf = { asOf: '2026-11-27', accounts: { X1: { YTD: { start: '2026-01-01', end: '2026-11-27', begin: 100, endBalance: 1300, deposits: 1100, withdrawals: 0, dividends: 10, interest: 0, fees: 0, market: 90, gain: 100 } } } };
  const rows = perfRows(perf);
  expect(rows).toEqual([{ account: 'X1', period: 'YTD', asOf: '2026-11-27', ...perf.accounts.X1.YTD }]);
  expect(perfFromRows(rows)).toEqual(perf);
  const ds = datasetFromTabs(null, { accounts: [{ number: 'X1', name: 'A', group: 'G', balance: 1300, todayGl: 0, todayGlPct: 0, asOf: '2026-11-30T00:00:00.000Z' }], performance: rows });
  expect(ds?.performance).toEqual(perf);
});

test('a payment posted after its "as of" day keeps both days through fidelity_transactions', () => {
  const { TRANSACTIONS: T } = require('./tabs') as typeof import('./tabs');
  const t = { account: 'X1', date: '2026-12-02', traded: '2026-11-27', mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'AAAA', qty: 0, net: 0.12, desc: 'DIVIDEND RECEIVED as of 2026-11-27 DEMO CO (AAAA) (Cash)', cancelled: false };
  const back = T.fromRow(T.toRow(t))!;
  expect([back.date, back.traded]).toEqual(['2026-12-02', '2026-11-27']);
  expect(txnStoreFromTabs([back], [{ account: 'X1', synced: '2026-12-02', at: '2026-12-02T23:00:00Z' }])!.rows[0]!.traded).toBe('2026-11-27');
});

test('the tax summary round-trips through fidelity_tax_summary, goes into the shown dataset and prints by its content', async () => {
  // made-up boxes of two accounts and two years
  const tax: TaxSummary = { years: {
    '2025': { X1: { asOf: '2026-01-31', boxes: { '1099-DIV 1A': 40.5, '1099-DIV 1B': 30 }, shortTerm: null, longTerm: 12 } },
    '2026': { X1: { asOf: '2026-12-03', boxes: { '1099-DIV 1A': 12.25, '1099-INT 1': 0 }, shortTerm: -3.5, longTerm: null }, X2: { asOf: '2026-12-03', boxes: { '1099-MISC 8': 1 }, shortTerm: null, longTerm: null } },
  } };
  expect(TAX_SUMMARY.name).toBe('fidelity_tax_summary');
  expect(TAX_SUMMARY.columns).toEqual(['account_number', 'tax_year', 'form_type', 'box_number', 'amount', 'as_of']);
  expect(TAB_NAMES).toContain('fidelity_tax_summary');
  expect(DATA_SETS).toContain('taxes');
  expect(SET_TABS.taxes).toEqual(['fidelity_tax_summary']);
  const rows = taxSummaryRows(tax).map((r) => TAX_SUMMARY.fromRow(TAX_SUMMARY.toRow(r))!);
  expect(TAX_SUMMARY.idOf(rows[0]!)).toBe('X1|2025|1099-DIV|1A');
  const shown = datasetFromTabs(ds, { taxes: rows })!;
  expect(shown.taxSummary).toEqual(tax);
  expect(shown.taxSummaryAt).toBe(ds.builtAt);
  expect(shown.positions).toEqual(ds.positions);
  expect(datasetFromTabs(shown, { taxes: [] })!.taxSummary).toEqual(tax); // an empty tab keeps the shown one
  expect(datasetFromTabs({ ...shown, taxSummaryAt: '2026-12-03T15:00:00.000Z' }, { taxes: rows })!.taxSummaryAt).toBe('2026-12-03T15:00:00.000Z');
  const data = { ds: { ...ds, taxSummary: tax }, store };
  expect(fingerprint('taxes', { ds: { ...ds, taxSummary: JSON.parse(JSON.stringify(tax)) as TaxSummary }, store })).toBe(fingerprint('taxes', data)!);
  const moved: TaxSummary = { years: { ...tax.years, '2026': { ...tax.years['2026']!, X2: { ...tax.years['2026']!.X2!, boxes: { '1099-MISC 8': 2 } } } } };
  expect(fingerprint('taxes', { ds: { ...ds, taxSummary: moved }, store })).not.toBe(fingerprint('taxes', data)!);
  expect(fingerprint('taxes', { ds, store })).toBeNull();
  expect(fingerprint('taxes', { ds: { ...ds, taxSummary: { years: {} } }, store })).toBeNull();
  expect(parseSignal(JSON.stringify({ at: 1, sets: ['taxes'] }))).toEqual({ at: 1, sets: ['taxes'] });
  const fake = many({ readRows: async <T,>(spec: { name: string }): Promise<T[]> => (spec.name === TAX_SUMMARY.name ? (rows as unknown as T[]) : []) });
  expect(await readSets(fake, ['taxes'])).toEqual({ taxes: rows });
  const missing = many({ readRows: async <T,>(spec: { name: string }): Promise<T[]> => { throw new SheetsError(`Google Sheets 400 on read ${spec.name}`, 400); } });
  expect(await readSets(missing, ['taxes'])).toEqual({ taxes: [] });
});

test('price ranges round-trip through fidelity_price_ranges, go into the shown dataset and print without the run time', async () => {
  // made-up funds and prices (public repo)
  const ranges = {
    AAAAX: { asOf: '2026-11-24', close: 20.5, since: '2015-01-02', low: [20.1, 19, 18, 17, 16, 15, 14, 13, 12.25], high: [21, 22, 23, 24, 25, 26, 27, 28, 29.5], source: 'fidelity' as const },
    BBBBX: { asOf: '2026-11-24', close: 10, since: '2025-03-05', low: [9.9, 9.5, 9, 8.5, 8, null, null, null, null], high: [10.2, 10.5, 11, 11.5, 12, null, null, null, null], source: 'fidelity' as const },
  };
  expect(PRICE_RANGES.columns).toEqual(['symbol_name', 'as_of', 'close', 'since', 'low_1w', 'high_1w', 'low_1m', 'high_1m', 'low_1q', 'high_1q', 'low_6m', 'high_6m', 'low_1y', 'high_1y', 'low_2y', 'high_2y', 'low_3y', 'high_3y', 'low_5y', 'high_5y', 'low_10y', 'high_10y']);
  expect(TAB_NAMES).toContain('fidelity_price_ranges');
  expect(SET_TABS.ranges).toEqual(['fidelity_price_ranges', 'fidelity_price_candles']);
  const cells = PRICE_RANGES.toRow(rangeRows(ranges)[1]!);
  expect(cells.slice(0, 6)).toEqual(['BBBBX', '2026-11-24', 10, '2025-03-05', 9.9, 10.2]);
  expect(cells.slice(14)).toEqual(['', '', '', '', '', '', '', '']); // the windows the fund is too young for
  // a sheet gives numbers back as numbers or as text: both read
  const rows = rangeRows(ranges).map((r) => PRICE_RANGES.fromRow(PRICE_RANGES.toRow(r).map((c) => (typeof c === 'number' ? String(c) : c)))!);
  expect(rangesFromRows(rows)).toEqual(ranges);
  const shown = datasetFromTabs(ds, { ranges: rows })!;
  expect(shown.ranges).toEqual(ranges);
  expect(shown.rangesAt).toBe(ds.builtAt);
  expect(shown.positions).toEqual(ds.positions);
  expect(datasetFromTabs(shown, { ranges: [] })!.ranges).toEqual(ranges); // an empty or missing tab keeps the shown ranges
  const data = { ds: { ...ds, ranges, rangesAt: '2026-11-24T10:00:00.000Z' }, store };
  expect(fingerprint('ranges', { ...data, ds: { ...data.ds, rangesAt: '2026-11-25T10:00:00.000Z' } })).toBe(fingerprint('ranges', data)!);
  expect(fingerprint('ranges', { ds: { ...ds, ranges: { ...ranges, AAAAX: { ...ranges.AAAAX, close: 20.75 } } }, store })).not.toBe(fingerprint('ranges', data)!);
  expect(fingerprint('ranges', { ds, store })).toBeNull();
  expect(DATA_SETS).toContain('ranges');
  const missing = many({ readRows: async <T,>(spec: { name: string }): Promise<T[]> => { throw new SheetsError(`Google Sheets 400 on read ${spec.name}`, 400); } });
  expect(await readSets(missing, ['ranges'])).toEqual({ ranges: [], candles: [] });
});

test('the candles of the userscript round-trip through fidelity_price_candles, go into the shown dataset and its print', async () => {
  // made-up fund and closes (public repo)
  const c = { asOf: '2026-11-24', close: 34, since: '2015-01-02', D: [['2026-11-20', 30, 30, 30], ['2026-11-23', 33, 33, 33], ['2026-11-24', 34, 34, 34]], W: [['2026-11-09', 19, 25, 25], ['2026-11-16', 26, 30, 30], ['2026-11-23', 33, 34, 34]], M: [['2026-09-01', 11, 40, 40], ['2026-10-01', 11, 41, 41], ['2026-11-01', 11, 34, 34]], Q: [null, ['2026-07-01', 11, 41, 40], ['2026-10-01', 11, 41, 34]], Y: [['2024-01-01', 11, 41, 41], ['2025-01-01', 11, 41, 41], ['2026-01-01', 11, 41, 34]], ath: [[41, '2015-01-31'], [41, '2015-01-31']], source: 'fidelity' as const } as unknown as import('../price-candles').SymbolCandles;
  const candles = { AAAAX: c };
  expect(PRICE_CANDLES.columns).toEqual(['symbol_name', 'as_of', 'close', 'since', 'candles_d', 'candles_w', 'candles_m', 'candles_q', 'candles_y', 'ath']);
  expect(TAB_NAMES).toContain('fidelity_price_candles');
  const cells = PRICE_CANDLES.toRow(candleRows(candles)[0]!);
  expect(cells.slice(0, 5)).toEqual(['AAAAX', '2026-11-24', 34, '2015-01-02', '[["2026-11-20",30,30,30],["2026-11-23",33,33,33],["2026-11-24",34,34,34]]']);
  const rows = candleRows(candles).map((r) => PRICE_CANDLES.fromRow(PRICE_CANDLES.toRow(r).map((x) => (typeof x === 'number' ? String(x) : x)))!);
  expect(candlesFromRows(rows)).toEqual(candles);
  // a broken cell drops its row, never the others
  expect(candlesFromRows([{ ...rows[0]!, symbol: 'BBBBX', w: [['bad']] }, rows[0]!])).toEqual(candles);
  const ranges = { AAAAX: { asOf: '2026-11-24', close: 34, since: '2015-01-02', low: [33, 11, 11, 11, 11, 11, 11, 11, 11], high: [34, 41, 41, 41, 41, 41, 41, 41, 41], source: 'fidelity' as const } };
  const shown = datasetFromTabs(ds, { ranges: rangeRows(ranges), candles: rows })!;
  expect(shown.candles).toEqual(candles);
  expect(datasetFromTabs(shown, { ranges: [], candles: [] })!.candles).toEqual(candles); // an empty tab keeps the shown candles
  const data = { ds: { ...ds, ranges, candles }, store };
  expect(fingerprint('ranges', { ...data, ds: { ...data.ds, candles: { AAAAX: { ...c, close: 35 } } } })).not.toBe(fingerprint('ranges', data)!);
  // written with the ranges, after them
  const fake = fakeSheets();
  const client = new SheetsClient({ fetch: fake.fetch, getToken: async () => 'tok', spreadsheetId: 'sheet' });
  const { pushRanges } = await import('./sync');
  const lines: string[] = [];
  await pushRanges(client, data.ds, (l) => lines.push(l));
  expect(lines).toEqual(['fidelity_price_ranges: 1 rows', 'fidelity_price_candles: 1 rows']);
});

test('daily closes round-trip through fidelity_price_closes, print without the run time, and a long series keeps its newest bars', async () => {
  // made-up tickers and closes (public repo)
  const closes = {
    version: 1 as const, at: '2026-12-14T15:00:00.000Z', asked: { DEMC: '2026-12-12' },
    symbols: {
      DEMO: { from: '2026-01-02', asOf: '2026-01-06', days: [0, 3, 4], closes: [10, 10.5, 10.25] },
      DEMB: { from: '2026-02-02', asOf: '2026-02-03', days: [0, 1], closes: [20, 20.1234] },
    },
  };
  expect(PRICE_CLOSES.name).toBe('fidelity_price_closes');
  expect(PRICE_CLOSES.columns).toEqual(['symbol_name', 'first_date', 'as_of', 'day_offsets', 'closes']);
  expect(TAB_NAMES).toContain('fidelity_price_closes');
  expect(SET_TABS.closes).toEqual(['fidelity_price_closes']);
  expect(DATA_SETS.indexOf('closes')).toBe(DATA_SETS.length - 3); // realized (2026-12-18) and payouts (2026-12-27) came after it
  // by symbol, the offsets and closes as JSON cells
  expect(closeRows(closes).map((r) => r.symbol)).toEqual(['DEMB', 'DEMO']);
  expect(PRICE_CLOSES.toRow(closeRows(closes)[1]!)).toEqual(['DEMO', '2026-01-02', '2026-01-06', '[0,3,4]', '[10,10.5,10.25]']);
  const rows = closeRows(closes).map((r) => PRICE_CLOSES.fromRow(PRICE_CLOSES.toRow(r))!);
  expect(closesFromRows(rows)).toEqual(closes.symbols);
  // a broken row is left out, never the others
  expect(closesFromRows([{ ...rows[0]!, symbol: 'DEMX', days: [3, 1] }, { ...rows[0]!, symbol: 'DEMY', closes: [1] }, rows[1]!])).toEqual({ DEMO: closes.symbols.DEMO });
  // the print leaves the run time and the asks out
  const print = fingerprint('closes', { ds: null, store: null, closes })!;
  expect(fingerprint('closes', { ds: null, store: null, closes: { ...closes, at: '2026-12-15T15:00:00.000Z', asked: {} } })).toBe(print);
  expect(fingerprint('closes', { ds: null, store: null, closes: { ...closes, symbols: { ...closes.symbols, DEMB: { ...closes.symbols.DEMB, closes: [20, 20.5] } } } })).not.toBe(print);
  expect(fingerprint('closes', { ds: null, store: null, closes: { ...closes, symbols: {} } })).toBeNull();
  expect(fingerprint('closes', { ds: null, store: null })).toBeNull();
  // a series whose cells would pass 45,000 characters drops its oldest bars until both fit; the newest close stays
  const n = 9000;
  const long = { from: '2000-01-03', asOf: '', days: Array.from({ length: n }, (_, i) => i), closes: Array.from({ length: n }, (_, i) => Math.round((100 + i / 10000) * 1e4) / 1e4) };
  long.asOf = addDays(long.from, n - 1);
  const [cut] = closeRows({ ...closes, symbols: { DEMO: long } });
  expect(JSON.stringify(cut!.days).length).toBeLessThanOrEqual(CLOSES_CELL_CHARS);
  expect(JSON.stringify(cut!.closes).length).toBeLessThanOrEqual(CLOSES_CELL_CHARS);
  expect(cut!.asOf).toBe(long.asOf);
  expect(cut!.closes[cut!.closes.length - 1]).toBe(long.closes[n - 1]);
  expect(cut!.from > long.from).toBe(true);
  // one bar fewer would not fit: only what had to go went
  const kept = cut!.closes.length;
  expect(JSON.stringify(long.closes.slice(n - kept - 1)).length).toBeGreaterThan(CLOSES_CELL_CHARS);
  // written and read back through a sheet
  const fake = fakeSheets();
  const client = new SheetsClient({ fetch: fake.fetch, getToken: async () => 'tok', spreadsheetId: 'sheet' });
  const { pushCloses } = await import('./sync');
  const lines: string[] = [];
  await pushCloses(client, closes, (l) => lines.push(l));
  expect(lines).toEqual(['fidelity_price_closes: 2 rows']);
  expect(closesFromRows((await readSets(client, ['closes'])).closes!)).toEqual(closes.symbols);
  const missing = many({ readRows: async <T,>(spec: { name: string }): Promise<T[]> => { throw new SheetsError(`Google Sheets 400 on read ${spec.name}`, 400); } });
  expect(await readSets(missing, ['closes'])).toEqual({ closes: [] });
});

test('the 401k daily balances: their own tab with the monthly columns, in the adp set, its print and its read', async () => {
  // made-up fund and amounts (public repo)
  expect(ADP_DAILY.name).toBe('adp_mykplan_balances_daily');
  expect(ADP_DAILY.columns).toEqual(ADP_BALANCES.columns);
  expect(ADP_DAILY.columns).toEqual(['date', 'fund_name', 'quantity', 'price', 'balance']);
  expect(TAB_NAMES).toContain('adp_mykplan_balances_daily');
  expect(SET_TABS.adp).toEqual(['adp_mykplan_transactions', 'adp_mykplan_balances_monthly', 'adp_mykplan_balances_daily']);
  const day = { date: '2026-11-24', fund: 'DEMO INDEX FUND', quantity: 100.5, price: 20.25, value: 2035.13 };
  expect(ADP_DAILY.idOf(day)).toBe('2026-11-24|DEMO INDEX FUND');
  expect(ADP_DAILY.fromRow(ADP_DAILY.toRow(day))).toEqual(day);
  const adp = { version: 1 as const, at: 'x', through: '2026-11-24', rows: [{ date: '2026-11-20', payDate: '', fund: 'DEMO INDEX FUND', type: 't', kind: 'dividend' as const, source: '' as const, quantity: 0, price: 0, net: 1 }], balances: [], daily: [day], closed: [] };
  const print = fingerprint('adp', { ds: null, store: null, adp })!;
  expect(fingerprint('adp', { ds: null, store: null, adp: { ...adp, daily: [{ ...day, value: 2040 }] } })).not.toBe(print);
  expect(fingerprint('adp', { ds: null, store: null, adp: { ...adp, closed: ['2026-11-26'] } })).not.toBe(print);
  expect(fingerprint('adp', { ds: null, store: null, adp: JSON.parse(JSON.stringify(adp)) })).toBe(print);
  const fake = many({ readRows: async <T,>(spec: { name: string }): Promise<T[]> => (spec.name === ADP_DAILY.name ? ([day] as unknown as T[]) : []) });
  expect(await readSets(fake, ['adp'])).toEqual({ adp: [], adpBalances: [], adpDaily: [day] });
  const missing = many({ readRows: async <T,>(spec: { name: string }): Promise<T[]> => { throw new SheetsError(`Google Sheets 400 on read ${spec.name}`, 400); } });
  expect(await readSets(missing, ['adp'])).toEqual({ adp: [], adpBalances: [], adpDaily: [] });
});

test('no balance row for the day of a Saturday or a Sunday', () => {
  const at = (asOf: string) => balanceRows({ ...ds, history: undefined, asOf }).length;
  expect(at('As of Nov-21-2026 9:00 a.m. ET')).toBe(0); // Saturday
  expect(at('As of Nov-22-2026 9:00 a.m. ET')).toBe(0); // Sunday
  expect(at('As of Nov-20-2026 4:01 p.m. ET')).toBe(2); // Friday
});

// review FT4: positions not read in this pass keep their own read time
test('positions kept from an earlier read keep their time in the sheet; the print does not change with the time alone', () => {
  const T0 = '2026-11-01T15:00:00.000Z';
  const T1 = '2026-11-21T15:00:00.000Z';
  const prev = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: T0 });
  // the next read holds only the first account (one account chosen on the site, or the other login not open)
  const next = buildDataset({ rows: ROWS.filter((r) => r.actNum === 'X10000001'), sidebar: [], asOf: null, builtAt: T1 });
  const merged = mergeDatasets(prev, next);
  const times = (acct: string) => Array.from(new Set(positionRows(merged).filter((p) => p.account === acct).map((p) => p.asOf)));
  expect(times('X10000001')).toEqual([T1]);
  expect(times('200000002')).toEqual([T0]);
  // a copy from before the field: the dataset's time
  expect(positionRows({ ...merged, positions: merged.positions.map(({ asOf: _a, ...p }) => p) }).every((p) => p.asOf === T1)).toBe(true);
  // the same positions read an hour later print the same: no write
  const later = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: '2026-11-01T16:00:00.000Z' });
  expect(fingerprint('positions', { ds: later, store: null })).toBe(fingerprint('positions', { ds: prev, store: null })!);
  // and the viewer reads each row's time back
  const back = datasetFromTabs(null, { positions: positionRows(merged) })!;
  expect(back.positions.find((p) => p.account === '200000002')!.asOf).toBe(T0);
  expect(back.builtAt).toBe(T1);
});

// review FT5: one symbol twice in an account reaches the sheet twice
test('a symbol held twice in one account (cash and margin) is written and read back as two rows', async () => {
  const twice = { ...ds, positions: ds.positions.concat(ds.positions.filter((p) => p.symbol === 'AAAA').map((p) => ({ ...p, quantity: 1, currentValue: 400 }))) };
  const fake = fakeSheets();
  const c = new SheetsClient({ fetch: fake.fetch, getToken: async () => 'tok', spreadsheetId: 'sheet' });
  await pushPositions(c, twice, () => {});
  const back = await c.readRows(POSITIONS);
  expect(back.filter((p) => p.symbol === 'AAAA').map((p) => p.quantity)).toEqual([2.5, 1]);
  expect(back).toHaveLength(twice.positions.length);
});

test('the first load of every set asks for all its tabs in one batchGet first; tabs not created yet read as empty', async () => {
  const fake = fakeSheets();
  const c = new SheetsClient({ fetch: fake.fetch, getToken: async () => 't', spreadsheetId: 'book' });
  const tabs = await readSets(c, DATA_SETS);
  expect(fake.calls[0]!.url).toContain('/values:batchGet?');
  expect(tabs.accounts).toEqual([]);
  expect(tabs.adpDaily).toEqual([]);
  expect(tabs.closes).toEqual([]);
});

const slim = (fields: Record<string, string | number>): ReturnType<typeof buildDataset> => ({
  ...ds,
  positions: [{ account: 'X10000001', kind: 'position', symbol: 'AAAA', description: 'ALPHA DEMO CORP', fields } as (typeof ds.positions)[number]],
});

test('only the fields the viewer reads go into the positions cell, and a dropped key changes no print', () => {
  const a = slim({ volume: 10, meta_row_id: 7 });
  const cell = POSITIONS.toRow(positionRows(a)[0]!).at(-1);
  expect(cell).toBe('{"volume":10}');
  expect(fingerprint('positions', { ds: a, store })).toBe(fingerprint('positions', { ds: slim({ volume: 10, meta_row_id: 8 }), store })!);
  expect(fingerprint('positions', { ds: a, store })).not.toBe(fingerprint('positions', { ds: slim({ volume: 11, meta_row_id: 7 }), store })!);
});

test('an old tab row with extra keys in fields still reads with both keys', () => {
  const row = POSITIONS.toRow(positionRows(slim({ volume: 10 }))[0]!);
  row[row.length - 1] = '{"volume":10,"meta_row_id":7}';
  expect(POSITIONS.fromRow(row)!.fields).toEqual({ volume: 10, meta_row_id: 7 });
});

test('workforce: the pay statements are its third tab, the deduction lines its fourth, printed without the run time, written and read back', async () => {
  expect(SET_TABS.workforce).toEqual(['adp_workforce_pay', 'adp_workforce_w2', 'adp_workforce_statements', 'adp_workforce_deductions']);
  expect(WORKFORCE_DEDUCTIONS.columns).toEqual(['tax_year', 'span', 'pay_date', 'statement_order', 'category', 'deduction_name', 'pre_tax', 'amount']);
  const dental = { year: '2026', span: 'paycheck' as const, payDate: '2026-12-18', order: 0, category: 'Benefits', name: 'Ts Dental', pretax: true, amount: 10 };
  expect(WORKFORCE_DEDUCTIONS.fromRow(WORKFORCE_DEDUCTIONS.toRow(dental))).toEqual(dental);
  expect(WORKFORCE_STATEMENTS.columns).toEqual(['pay_date', 'statement_order', 'gross_wages', 'pretax_401k', 'other_pretax', 'taxes', 'federal_additional_withholding', 'state_additional_withholding']);
  expect(WORKFORCE_STATEMENTS.fromRow(WORKFORCE_STATEMENTS.toRow(SIX[0]!))).toEqual(SIX[0]!);
  // 0 is a number, an unknown amount an empty cell; a row of a sheet without the two columns reads
  const cells = WORKFORCE_STATEMENTS.toRow({ ...SIX[0]!, federalExtra: 0, stateExtra: null, slipVersion: 1 });
  expect(cells.slice(6)).toEqual([0, '']);
  expect(WORKFORCE_STATEMENTS.fromRow(cells)).toEqual({ ...SIX[0]!, federalExtra: 0 });
  expect(WORKFORCE_STATEMENTS.fromRow(cells.slice(0, 6))).toEqual(SIX[0]!);
  const print = (workforce: typeof SIX_STORE) => fingerprint('workforce', { ds: null, store: null, workforce })!;
  expect(print({ ...SIX_STORE, at: 'later' })).toBe(print(SIX_STORE));
  // the script's own notes about the PDFs are not in the sheet, the amounts are
  expect(print({ ...SIX_STORE, statements: SIX.map((s) => ({ ...s, slipTried: '2026-04-01', slipVersion: 1 })) })).toBe(print(SIX_STORE));
  expect(print({ ...SIX_STORE, statements: SIX.map((s) => ({ ...s, federalExtra: 50 })) })).not.toBe(print(SIX_STORE));
  expect(print({ ...SIX_STORE, statements: [{ ...SIX[0]!, gross: 4_001 }, ...SIX.slice(1)] })).not.toBe(print(SIX_STORE));
  const writes: Array<[string, number]> = [];
  const counting = { writeAll: async (spec: { name: string }, rows: unknown[]) => { writes.push([spec.name, rows.length]); return { written: rows.length }; } } as unknown as SheetsClient;
  await pushWorkforce(counting, SIX_STORE, () => {});
  expect(writes).toEqual([['adp_workforce_pay', 1], ['adp_workforce_w2', 0], ['adp_workforce_statements', 6], ['adp_workforce_deductions', 0]]);
  const reading = { readMany: async (specs: Array<{ name: string }>) => specs.map((s) => [s.name]) } as unknown as SheetsClient;
  const read = await readSets(reading, ['workforce']);
  expect(read.workforceStatements).toEqual(['adp_workforce_statements'] as never);
  expect(read.workforceDeductions).toEqual(['adp_workforce_deductions'] as never);
});

test('closed positions: the realized set stands before payouts, writes its two tabs, prints without the run time and reads back', async () => {
  // made-up accounts, symbols and amounts (public repo)
  expect(DATA_SETS[DATA_SETS.length - 2]).toBe('realized');
  expect(SET_TABS.realized).toEqual(['fidelity_closed_positions', 'fidelity_closed_lots']);
  expect(TAB_NAMES.slice(-2)).toEqual(['fidelity_closed_positions', 'fidelity_closed_lots']);
  const print = fingerprint('realized', { ds: null, store: null, realized: REALIZED_STORE })!;
  expect(fingerprint('realized', { ds: null, store: null, realized: { ...REALIZED_STORE, at: '2026-12-19T21:00:00.000Z' } })).toBe(print);
  expect(fingerprint('realized', { ds: null, store: null, realized: { ...REALIZED_STORE, years: {} } })).not.toBe(print);
  expect(fingerprint('realized', { ds: null, store: null })).toBeNull();
  // the store of the parsed fixture (no lots yet): 3 positions and 3 account totals, no lot rows
  const bare = mergeRealized(null, '2026', parseClosedPositions(CLOSED_POSITIONS, ['X00001111', 'X00002222', 'X00003333']).accounts, 'T1');
  const writes: Array<[string, number]> = [];
  const lines: string[] = [];
  const counting = { writeAll: async (spec: { name: string }, rows: unknown[]) => { writes.push([spec.name, rows.length]); return { written: rows.length }; } } as unknown as SheetsClient;
  const { pushRealized } = await import('./sync');
  await pushRealized(counting, bare, (l) => lines.push(l));
  expect(writes).toEqual([['fidelity_closed_positions', 6], ['fidelity_closed_lots', 0]]);
  expect(lines).toEqual(['fidelity_closed_positions: 6 rows', 'fidelity_closed_lots: 0 rows']);
  // written and read back through a sheet
  const fake = fakeSheets();
  const client = new SheetsClient({ fetch: fake.fetch, getToken: async () => 'tok', spreadsheetId: 'sheet' });
  await pushRealized(client, REALIZED_STORE, () => undefined);
  const back = await readSets(client, ['realized']);
  expect(realizedFromRows(back.realizedPositions!, back.realizedLots!, REALIZED_STORE.at)).toEqual(REALIZED_STORE);
  const missing = many({ readRows: async <T,>(spec: { name: string }): Promise<T[]> => { throw new SheetsError(`Google Sheets 400 on read ${spec.name}`, 400); } });
  expect(await readSets(missing, ['realized'])).toEqual({ realizedPositions: [], realizedLots: [] });
});
