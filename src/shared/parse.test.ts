/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { ROWS, SIDEBAR } from './fixtures/grid';
import { basisFromRows, buildDataset, flatten, isoDate, money, positionOf, reconcile, type GridRow } from './parse';

test('dates and money as the site shows them', () => {
  expect(isoDate('Dec-12-2026')).toBe('2026-12-12');
  expect(isoDate('--')).toBeNull();
  expect(money('$1,234.56')).toBe(1234.56);
  expect(money('-$12.00')).toBe(-12);
  expect(money('(+5.71%)')).toBe(5.71);
  expect(money('--')).toBeUndefined();
  expect(money('Quarterly')).toBeUndefined();
});

test('flatten keeps every field: dates as ISO, numbers as numbers, words for codes, numbers with words twice', () => {
  const f = flatten(ROWS[2]!);
  expect(f.ex_date).toBe('2026-12-12');
  expect(f.quantity).toBe(2.5);
  expect(f.dividend_frequency).toBe('Quarterly');
  expect(f.market_cap).toBe(234930000000);
  expect(f.market_cap_text).toBe('Large cap ($234.93B)');
  expect(f.week_52_low).toBe(300);
  expect(f.symbol_description).toBe('ALPHA DEMO CORP');
  expect(f.meta_security_type).toBe('Equity');
  expect(f.sec_yield).toBeUndefined(); // "--"
  expect(f.morningstar_rate).toBeUndefined();
  expect(f.display_icons).toBe('[{"type":"E"}]');
  expect(Object.keys(f).some((k) => k.startsWith('tradActns'))).toBe(false);
});

test('a position row becomes a Position; account rows do not', () => {
  const p = positionOf(ROWS[2]!)!;
  expect(p).toMatchObject({ account: 'X10000001', kind: 'position', symbol: 'AAAA', quantity: 2.5, lastPrice: 400, currentValue: 1000, todayGlPct: 1, exDate: '2026-12-12', payDate: '2027-01-05', paymentFrequency: 'Quarterly', low52: 300, high52: 410, sector: 'Energy' });
  expect(positionOf(ROWS[1]!)).toMatchObject({ kind: 'core', symbol: 'SPAXX', currentValue: 25.5, secYield: 3.58 });
  expect(positionOf(ROWS[3]!)).toMatchObject({ kind: 'pending', symbol: 'Pending activity', currentValue: -16.46 });
  expect(positionOf(ROWS[0]!)).toBeNull();
  expect(positionOf(ROWS[5]!)).toBeNull();
});

test('buildDataset: accounts from the list completed by the grid totals, cash and pending summed', () => {
  const ds = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: 'As of Nov-20-2026 4:01 p.m. ET', builtAt: '2026-11-20T21:01:00.000Z' });
  expect(ds.accounts.map((a) => [a.number, a.group, a.type])).toEqual([['X10000001', 'Investment', 'Brokerage'], ['200000002', 'Retirement', 'ROTH IRA']]);
  expect(ds.accounts[0]).toMatchObject({ balance: 1525.5, todayGl: 12.3, totalGl: 100, costBasis: 900, estAnnualIncome: 25, cash: 25.5, pending: -16.46 });
  expect(ds.positions.map((p) => `${p.account}:${p.kind}:${p.symbol}`)).toEqual(['X10000001:core:SPAXX', 'X10000001:position:AAAA', 'X10000001:pending:Pending activity', '200000002:position:BBBB']);
  expect(ds.warnings).toEqual([]);
  // an account seen only in the grid lands in "Other"
  const lone = buildDataset({ rows: ROWS, sidebar: [], asOf: null, builtAt: 't' });
  expect(lone.accounts.map((a) => a.group)).toEqual(['Other', 'Other']);
  expect(buildDataset({ rows: [], sidebar: [], asOf: null, builtAt: 't' }).warnings).toEqual(['the positions grid had no rows']);
});

test('a view with no dividend columns: the dividend event Fidelity attaches to the row gives the dates and the amount', () => {
  const p = positionOf({ rowType: 'POSITION', actNum: 'X10000001', sym: { name: 'CCCC' }, meta: { securityType: 'Equity', distributionEvents: { dividend: { exDate: 'Dec-20-2026', payDate: 'Jan-05-2027', perShareAmount: 0.3 } } } } as unknown as Parameters<typeof positionOf>[0])!;
  expect([p.exDate, p.payDate, p.dividendAmount]).toEqual(['2026-12-20', '2027-01-05', 0.3]);
  // the view's own columns win
  const a = positionOf(ROWS[2]!)!;
  expect([a.exDate, a.payDate]).toEqual(['2026-12-12', '2027-01-05']);
});

// review FT5: the rows of an account against its total
test('positions that add up to the account total pass; a dropped row and a doubled row are one warning each', () => {
  // the made-up fixture's Joint total is not its rows' sum: here it is set to securities + cash + pending
  const rows: GridRow[] = ROWS.map((r) => (r.rowType === 'ACCOUNT_TOTAL' && r.actNum === 'X10000001' ? { ...r, curVal: { val: 1009.04, disp: '$1,009.04' } } : r));
  const ok = buildDataset({ rows, sidebar: [], asOf: null, builtAt: '2026-12-08T15:00:00.000Z' });
  expect(reconcile(ok)).toEqual([]);
  // a total without the pending activity passes too (Fidelity's total may hold it or not)
  const noPending = rows.map((r) => (r.rowType === 'ACCOUNT_TOTAL' && r.actNum === 'X10000001' ? { ...r, curVal: { val: 1025.5, disp: '$1,025.50' } } : r));
  expect(reconcile(buildDataset({ rows: noPending, sidebar: [], asOf: null, builtAt: 't' }))).toEqual([]);
  // within $1 is fine
  expect(reconcile({ ...ok, accounts: ok.accounts.map((a) => (a.number === 'X10000001' ? { ...a, balance: 1009.9 } : a)) })).toEqual([]);
  // a position gone from the read
  const dropped = buildDataset({ rows: rows.filter((r) => !(r.rowType === 'POSITION' && r.actNum === 'X10000001')), sidebar: [], asOf: null, builtAt: 't' });
  expect(reconcile(dropped)).toEqual(['account 0001: its positions add up to 25.50, its total is 1009.04']);
  // a row counted twice in the other account
  const doubled = buildDataset({ rows: rows.concat(rows.filter((r) => r.rowType === 'POSITION' && r.actNum === '200000002')), sidebar: [], asOf: null, builtAt: 't' });
  expect(reconcile(doubled)).toEqual(['account 0002: its positions add up to 1600.00, its total is 800.00']);
  // an account with no positions in this read is not judged
  expect(reconcile({ accounts: ok.accounts, positions: ok.positions.filter((p) => p.account !== '200000002') })).toEqual([]);
});

test('basisFromRows: the basis is every row, Total G/L takes in the rows the web total left out (made-up numbers)', () => {
  const row = (symbol: string, kind: 'security' | 'core', currentValue: number, costBasisTotal: number | undefined, totalGl: number | undefined) => ({ account: 'X1', symbol, kind, currentValue, costBasisTotal, totalGl }) as unknown as Parameters<typeof basisFromRows>[1][number];
  const own = [row('AAAA', 'security', 110, 100, 10), row('BBBB', 'security', 48, 50, undefined), row('CASH', 'core', 20, undefined, undefined)];
  const r = basisFromRows({ totalGl: 10, costBasis: 100 }, own);
  expect(r.costBasis).toBe(150);
  expect(r.totalGl).toBe(8); // 10 from the web, BBBB 48 - 50 = -2 on top
  expect(r.totalGlPct).toBeCloseTo(5.333, 2);
  expect(basisFromRows({ totalGl: undefined }, own)).toEqual({}); // no web Total G/L: nothing to correct
  expect(basisFromRows({ totalGl: 5 }, [row('CASH', 'core', 20, undefined, undefined)])).toEqual({});
});
