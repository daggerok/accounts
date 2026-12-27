/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The numbers of the Combined Summary: each source as on its own page, then summed from cents, percents from the sums.
// Made-up accounts and amounts only
import { expect, test } from 'bun:test';
import type { AdpStore } from '../../shared/adp/mykplan';
import type { Account, Dataset } from '../../shared/model';
import type { PerfFlow } from '../../shared/performance';
import type { TxnStore } from '../../shared/transactions';
import { pnlByKind } from './combine';
import { byShelter, combinedHead, fidelityReturn, incomeOf, k401Numbers, mixExact, pnlColumns, sameUsd, shares, summaryMode, summarySections, hasSwitch, whole } from './combined';
import { mergeSeries, sumUsd, type Series } from './series';

const acct = (number: string, name: string, group: string, balance: number, totalGl: number, type = ''): Account => ({ number, name, group, type, balance, totalGl, asOf: '' });
const life = (gain: number, dividends: number, interest: number): PerfFlow => ({ start: '2024-01-02', end: '2026-12-01', begin: 0, endBalance: 0, deposits: 0, withdrawals: 0, dividends, interest, fees: 0, market: 0, gain });
const JOINT = acct('X10000001', 'Joint', 'Investment', 1525.5, 100, 'Brokerage');
const ROTH = acct('200000002', 'ROTH IRA', 'Retirement', 800, -20, 'ROTH IRA');
const DS = { version: 1, builtAt: '2026-12-02T21:00:00Z', asOf: null, warnings: [], positions: [], accounts: [JOINT, ROTH],
  performance: { asOf: '2026-12-01', accounts: { X10000001: { LIFE: life(225.5, 40.1, 2.2) }, '200000002': { LIFE: life(50, 10, 0) } } } } as unknown as Dataset;
const STORE: AdpStore = {
  version: 1, at: '2026-12-01T22:00:00Z', through: '2026-11-30',
  rows: [
    { date: '2026-01-15', payDate: '2026-01-15', fund: 'F', type: 'Contribution - Employee Roth 401k', kind: 'contribution', source: 'roth', quantity: 5, price: 20, net: 100 },
    { date: '2026-01-15', payDate: '2026-01-15', fund: 'F', type: 'Contribution - Employee Before-Tax', kind: 'contribution', source: 'pretax', quantity: 7.5, price: 20, net: 150 },
    { date: '2026-01-15', payDate: '2026-01-15', fund: 'F', type: 'Contribution - Employer Match', kind: 'contribution', source: 'match', quantity: 2.5, price: 20, net: 50 },
    { date: '2026-06-30', payDate: '', fund: 'F', type: 'Dividend', kind: 'dividend', source: '', quantity: 0.5, price: 21, net: 10.5 },
  ],
  balances: [{ date: '2026-01-31', fund: 'F', quantity: 15, price: 20.2, value: 303 }, { date: '2026-11-30', fund: 'F', quantity: 15.5, price: 22, value: 341 }],
};

test('the parts of a Summary: one source alone has no switch; both: the switch, then separate or combined with what cannot be combined', () => {
  expect(summaryMode({ fidelity: true, k401: false }, 'combined')).toBe('fidelity');
  expect(summaryMode({ fidelity: false, k401: true }, 'separate')).toBe('k401');
  expect(summaryMode({ fidelity: false, k401: false }, 'combined')).toBe('none');
  expect(summaryMode({ fidelity: true, k401: true }, 'combined')).toBe('combined');
  expect(summarySections('fidelity')).toEqual(['fidelity']);
  expect(summarySections('separate')).toEqual(['fidelity', 'k401']);
  expect(summarySections('combined')).toEqual(['combined', 'fidelityOnly', 'k401Only']);
  expect(summarySections('none')).toEqual([]);
  // the switch lives in the tabs panel (owner 2026-12-05) and only with both sources
  expect((['none', 'fidelity', 'k401', 'separate', 'combined'] as const).filter(hasSwitch)).toEqual(['separate', 'combined']);
});

test('Fidelity: Total return from its own results, the money put in = balance - Total return; the 401k as on ADP Summary', () => {
  const f = fidelityReturn(DS, [JOINT, ROTH], null, '2026-12-02');
  expect(f).toEqual({ balance: 2325.5, total: 275.5, pct: f.pct, income: 52.3, dividends: 50.1, interest: 2.2, invested: 2050 });
  const k = k401Numbers(STORE);
  // put in: the three contributions; total: 341 - 300; dividends: the one payment
  expect(k).toMatchObject({ balance: 341, invested: 300, total: 41, income: 10.5, asOf: '2026-11-30', bySource: { roth: 100, pretax: 150, employer: 50 } });
  expect(k.pct).toBeCloseTo((41 / 300) * 100);
  // no balance read yet: no Total return, no money put in
  expect(k401Numbers({ ...STORE, balances: [] })).toMatchObject({ total: null, invested: null, pct: null });
});

test('the combined head: dollars summed, Total return % = Σ return / Σ put in, never the average of the two percents', () => {
  const f = { ...fidelityReturn(DS, [JOINT, ROTH], null, '2026-12-02'), today: 8.3 };
  const k = k401Numbers(STORE);
  const h = combinedHead(f, k)!;
  expect(h.balance).toBe(2666.5);
  expect(h.invested).toBe(2350);
  expect(h.total).toBe(316.5);
  expect(sameUsd(h.total, f.total! + k.total!)).toBe(true);
  expect(h.totalPct).toBeCloseTo((316.5 / 2350) * 100);
  expect(h.totalPct).not.toBeCloseTo((f.pct! + k.pct!) / 2);
  expect(h.dividends).toBe(62.8);
  expect(h.today).toBe(8.3);
  expect(h.todayPct).toBeCloseTo((8.3 / (2666.5 - 8.3)) * 100);
  expect(h.incomeKnown).toBe(true);
  expect(combinedHead(f, { ...k, invested: null })).toBeNull();
  // Fidelity's dividends not known yet: the head says so instead of showing the 401k's alone as the whole
  expect(combinedHead({ ...f, income: null }, k)!.incomeKnown).toBe(false);
});

test('a period of the combined card: per source from the first day of the period, summed; All = the head', () => {
  const a: Series = { id: 'a', points: [{ date: '2026-01-01', value: 100 }, { date: '2026-06-01', value: 150 }, { date: '2026-12-01', value: 200 }], flows: [{ date: '2026-09-01', net: 20 }] };
  const b: Series = { id: 'b', points: [{ date: '2026-01-31', value: 50 }, { date: '2026-11-30', value: 80 }], flows: [{ date: '2026-03-15', net: 10 }] };
  const merged = mergeSeries([a, b]);
  const all = { change: 1, pct: 2 };
  const exact = mixExact([a, b], merged, all);
  expect(exact('All')).toBe(all);
  // 1Y reaches back past the start: from the first combined day, a from its value then, b from its first point
  const y = exact('1Y')!;
  expect(y.change).toBe((200 - 100 - 20) + (80 - 50 - 10));
  // another period starts later: each source from its last value on or before that day
  const m = exact('6M')!;
  expect(m.change).toBe(200 - 150 - 20 + (80 - 50 - 10));
  // without the transactions only All stays (the head's number), the other periods have none
  const unread = mixExact([a, b], merged, all, false);
  expect(unread('All')).toBe(all);
  expect(unread('6M')).toBeNull();
});

test('shares of the summed balance from the summed cents add up to 100%', () => {
  const s = shares([{ id: 'a', balance: 1525.5 }, { id: 'b', balance: 800 }, { id: 'k', balance: 341.01 }]);
  expect(s.total).toBe(2666.51);
  expect(whole(s.rows.map((r) => r.pct!))).toBe(true);
  expect(s.rows[2]!.pct).toBeCloseTo((341.01 / 2666.51) * 100);
  expect(shares([]).total).toBe(0);
});

test('P&L by kind: each Fidelity column adds up to its Total return, the 401k to its own, the grand total to the head', () => {
  const groups = byShelter([JOINT, ROTH]).map((g) => ({ ...g, ret: fidelityReturn(DS, g.accounts, null, '2026-12-02') }));
  expect(groups.map((g) => g.id)).toEqual(['taxable', 'free']);
  const k = k401Numbers(STORE);
  const cols = pnlColumns(groups, k)!;
  expect(cols.map((c) => c.id)).toEqual(['taxable', 'free', 'k401']);
  // taxable: 225.5 = interest 2.2 + dividends 40.1 + unrealized 100 + realized and other 83.2
  expect(cols[0]).toEqual({ id: 'taxable', kinds: { dividends: 40.1, unrealized: 100, realized: 83.2, interest: 2.2 }, invested: 1300 });
  expect(cols[2]).toEqual({ id: 'k401', kinds: { earnings: 10.5, unrealized: 30.5 }, invested: 300 });
  const t = pnlByKind(cols);
  expect(t.columns.map((c) => c.total)).toEqual([225.5, 50, 41]);
  expect(t.total).toBe(316.5);
  expect(t.pct).toBeCloseTo((316.5 / 2350) * 100);
  // with no results of Fidelity's yet the dividends and interest are one number and no interest row
  const noPerf = { ...DS, performance: undefined, history: { X10000001: [{ date: '2026-01-02', value: 1000 }, { date: '2026-12-01', value: 1525.5 }] } } as unknown as Dataset;
  // without the transactions the estimate from the history would count deposits as gain: no Total return, no table
  expect(pnlColumns([{ id: 'taxable', accounts: [JOINT], ret: fidelityReturn(noPerf, [JOINT], null, '2026-12-02') }], null)).toBeNull();
  const read: TxnStore = { version: 1, at: 't', synced: { X10000001: '2026-12-01' }, rows: [] };
  const plain = pnlColumns([{ id: 'taxable', accounts: [JOINT], ret: fidelityReturn(noPerf, [JOINT], read, '2026-12-02') }], null)!;
  expect(plain[0]!.kinds.interest).toBeUndefined();
  // nothing paid in yet
  expect(plain[0]!.kinds.dividends).toBe(0);
  expect(plain[0]!.kinds.realized).toBe(sumUsd([525.5, -100]));
  // a column with no Total return: no table
  expect(pnlColumns([{ id: 'free', accounts: [ROTH], ret: fidelityReturn(noPerf, [ROTH], null, '2026-12-02') }], null)).toBeNull();
});

test('income received: Fidelity by how it is taxed plus the 401k of the same window; nothing without Fidelity\'s history', () => {
  const r = incomeOf({ free: 1.5, deferred: 0, qualified: 3, ordinary: 2, interest: 0.25, unmarked: 0.5 }, 4)!;
  expect(r).toEqual({ total: 11.25, taxable: 5.75, qualified: 3, ordinary: 2.25, unmarked: 0.5, taxFree: 1.5, deferred: 0, k401: 4 });
  expect(sameUsd(r.total, r.taxable + r.taxFree + r.deferred + r.k401)).toBe(true);
  expect(incomeOf(null, 4)).toBeNull();
});
