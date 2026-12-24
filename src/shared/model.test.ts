/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { ROWS, SIDEBAR } from './fixtures/grid';
import { cleanAccount, cleanPosition, mergeDatasets, parseDataset } from './model';
import { buildDataset } from './parse';

const full = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: '2026-11-20T10:00:00.000Z' });

test('parseDataset refuses junk and other versions', () => {
  expect(parseDataset(JSON.stringify(full))?.positions.length).toBe(4);
  expect(parseDataset('{bad')).toBeNull();
  expect(parseDataset(JSON.stringify({ ...full, version: 99 }))).toBeNull();
});

test('parseDataset keeps only the valid accounts and positions of a damaged cache (TS3)', () => {
  const good = full.positions[0]!;
  const bad = { ...full, accounts: [null, 7, { name: 'no number' }, ...full.accounts], positions: [null, 'x', { ...good, symbol: 42 }, { ...good, kind: 'weird' }, { ...good, fields: undefined, symbol: 'NOFIELDS' }, ...full.positions] };
  const d = parseDataset(JSON.stringify(bad))!;
  expect(d.accounts).toHaveLength(full.accounts.length);
  expect(d.positions).toHaveLength(full.positions.length + 1);
  const nof = d.positions.find((p) => p.symbol === 'NOFIELDS')!;
  expect(nof.fields).toEqual({});
  expect(cleanAccount({ number: 5 })).toBeNull();
  expect(cleanPosition({ account: 'X', symbol: 'A', kind: 'core' })).toMatchObject({ fields: {}, description: '' });
});

test('a read of one account replaces only that account', () => {
  const one = buildDataset({ rows: ROWS.filter((r) => r.actNum === '200000002'), sidebar: SIDEBAR, asOf: null, builtAt: '2026-11-21T10:00:00.000Z' });
  one.positions[0]!.quantity = 11;
  const m = mergeDatasets(full, one);
  expect(m.builtAt).toBe('2026-11-21T10:00:00.000Z');
  expect(m.positions.filter((p) => p.account === 'X10000001')).toHaveLength(3);
  expect(m.positions.find((p) => p.symbol === 'BBBB')?.quantity).toBe(11);
  expect(m.accounts).toHaveLength(2);
  expect(mergeDatasets(null, one)).toBe(one);
});


test('an account the list no longer shows goes when it was empty (under $1), with its positions; one with money stays', () => {
  const empty = { number: 'Z00000009', name: 'Emptied', group: 'Other', balance: 0.01, asOf: '2026-12-02T20:00:00.000Z' };
  const other = { number: 'Y00000008', name: 'Other login', group: 'Investment', balance: 500, asOf: '2026-12-01T10:00:00.000Z' };
  const money = (account: string, v: number) => ({ account, kind: 'core' as const, symbol: 'SPAXX', description: '', currentValue: v, fields: {}, asOf: 'x' });
  const prev = { ...full, accounts: full.accounts.concat(empty, other), positions: full.positions.concat(money(empty.number, 0.01), money(other.number, 500)) };
  const m = mergeDatasets(prev, buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: '2026-12-08T10:00:00.000Z' }));
  expect(m.accounts.map((a) => a.number)).toEqual(['X10000001', '200000002', 'Y00000008']);
  expect(m.positions.some((p) => p.account === empty.number)).toBe(false);
  expect(m.positions.filter((p) => p.account === other.number)).toHaveLength(1);
  // the read listed nothing (no account list on the page): nothing is dropped
  const none = { ...buildDataset({ rows: [], sidebar: [], asOf: null, builtAt: '2026-12-08T11:00:00.000Z' }) };
  expect(mergeDatasets(prev, none).accounts.map((a) => a.number)).toContain(empty.number);
});

test('an account the grid lists with no rows and no money loses its old positions and totals; rows only missing stay (A-7)', () => {
  const ACC = '200000002';
  const read = (grid: 'none' | 'account' | 'total', balance: number, total = balance) => buildDataset({
    rows: ROWS.filter((r) => r.actNum !== ACC || (grid !== 'none' && r.rowType === 'ACCOUNT') || (grid === 'total' && r.rowType === 'ACCOUNT_TOTAL')).map((r) => (r.actNum === ACC && r.rowType === 'ACCOUNT_TOTAL' ? { ...r, curVal: { val: total, disp: `$${total}` } } : r)),
    sidebar: SIDEBAR.map((s) => (s.number === ACC ? { ...s, balance } : s)), asOf: null, builtAt: '2026-11-21T10:00:00.000Z',
  });
  const prev = { ...full, accounts: full.accounts.map((a) => (a.number === ACC ? { ...a, totalGl: 5, costBasis: 100 } : a)) };
  const held = (next: ReturnType<typeof read>) => mergeDatasets(prev, next).positions.filter((p) => p.account === ACC).length;
  expect(held(read('total', 0))).toBe(0);
  expect(held(read('account', 0))).toBe(0);
  const m = mergeDatasets(prev, read('account', 0));
  const acc = m.accounts.find((a) => a.number === ACC)!;
  expect([acc.balance, acc.totalGl, acc.costBasis]).toEqual([0, undefined, undefined]);
  expect(m.positions.filter((p) => p.account === 'X10000001')).toHaveLength(3);
  expect('emptied' in m).toBe(false);
  // only in the sidebar; with money by the sidebar or by the grid: the rows are not known to be gone
  expect(held(read('none', 0))).toBe(1);
  expect(held(read('total', 800))).toBe(1);
  expect(held(read('total', 800, 0))).toBe(1);
  expect(held(read('total', 0, 800))).toBe(1);
});

test('the betas survive a stored copy and a later read of the grid; broken entries are dropped', () => {
  const withBetas = { ...full, betas: { AAAA: { beta: 1.2, source: 'stock5y' as const, asOf: 'x' } }, betasAt: '2026-11-20T11:00:00.000Z' };
  const back = parseDataset(JSON.stringify({ ...withBetas, betas: { ...withBetas.betas, BAD: { beta: 'x', source: 'stock5y' }, ODD: { beta: 1, source: 'guess' } } }))!;
  expect(back.betas).toEqual(withBetas.betas);
  expect(back.betasAt).toBe('2026-11-20T11:00:00.000Z');
  const next = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: '2026-11-21T10:00:00.000Z' });
  const m = mergeDatasets(back, next);
  expect(m.betas).toEqual(withBetas.betas);
  expect(m.betasAt).toBe('2026-11-20T11:00:00.000Z');
});

test('the tax summary survives a stored copy and a later read of the grid; a broken one is dropped', () => {
  const taxSummary = { years: { '2026': { X10000001: { asOf: '2026-12-03', boxes: { '1099-DIV 1A': 12.5, '1099-INT 1': 0 }, shortTerm: 1.5, longTerm: null } } } };
  const back = parseDataset(JSON.stringify({ ...full, taxSummary, taxSummaryAt: '2026-12-03T15:00:00.000Z' }))!;
  expect(back.taxSummary).toEqual(taxSummary);
  expect(back.taxSummaryAt).toBe('2026-12-03T15:00:00.000Z');
  const m = mergeDatasets(back, buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: '2026-12-03T16:00:00.000Z' }));
  expect(m.taxSummary).toEqual(taxSummary);
  expect(m.taxSummaryAt).toBe('2026-12-03T15:00:00.000Z');
  const broken = parseDataset(JSON.stringify({ ...full, taxSummary: { years: 'x' }, taxSummaryAt: 5 }))!;
  expect(broken.taxSummary).toBeUndefined();
  expect(broken.taxSummaryAt).toBeUndefined();
});

test('a read of a view without the sector and dividend columns keeps those values of the previous read (owner 2026-12-04)', () => {
  const overview = ROWS.map((r) => { const c = JSON.parse(JSON.stringify(r)) as Record<string, unknown>; if (c.rowType === 'POSITION') { delete c.sector; delete c.exDvDte; delete c.pyDte; delete c.distYld; delete c.dvAmt; } return c; });
  const next = buildDataset({ rows: overview as typeof ROWS, sidebar: SIDEBAR, asOf: null, builtAt: '2026-11-21T10:00:00.000Z' });
  expect(next.positions.find((p) => p.symbol === 'AAAA')?.sector).toBeUndefined();
  expect(next.warnings).toContain('the positions view has no Sector, Ex-date or Dist. yield columns');
  const a = mergeDatasets(full, next).positions.find((p) => p.symbol === 'AAAA')!;
  expect([a.sector, a.exDate, a.payDate, a.distRate, a.dividendAmount]).toEqual(['Energy', '2026-12-12', '2027-01-05', 2.5, 0.25]);
  // a view with the columns is taken as it is: a date Fidelity no longer shows is not brought back
  const fresh = buildDataset({ rows: ROWS.map((r) => (r.rowType === 'POSITION' && r.actNum === 'X10000001' ? { ...r, exDvDte: { val: '--', disp: '--' } } : r)), sidebar: SIDEBAR, asOf: null, builtAt: '2026-11-22T10:00:00.000Z' });
  expect(mergeDatasets(full, fresh).positions.find((p) => p.symbol === 'AAAA')?.exDate).toBeUndefined();
});

test('the price ranges of Fidelity survive a stored copy and a later read of the grid; broken entries are dropped', () => {
  const ranges = { AAAAX: { asOf: '2026-11-20', close: 20, since: '2015-01-02', low: [19, 18, 17, 16, 15, 14, 13, 12, null], high: [21, 22, 23, 24, 25, 26, 27, 28, null], source: 'fidelity' as const } };
  const withRanges = { ...full, ranges, rangesAt: '2026-11-20T11:00:00.000Z' };
  const back = parseDataset(JSON.stringify({ ...withRanges, ranges: { ...ranges, BADX: { asOf: 'x' } } }))!;
  expect(back.ranges).toEqual(ranges);
  expect(back.rangesAt).toBe('2026-11-20T11:00:00.000Z');
  const next = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: '2026-11-21T10:00:00.000Z' });
  const m = mergeDatasets(back, next);
  expect(m.ranges).toEqual(ranges);
  expect(m.rangesAt).toBe('2026-11-20T11:00:00.000Z');
});
