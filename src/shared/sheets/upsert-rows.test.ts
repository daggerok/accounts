/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { BALANCES, type BalanceRow } from './tabs';
import { keepFilled } from './sync';
import { planUpsert } from './upsert-rows';

// made-up balances only
const byDate = (x: BalanceRow, y: BalanceRow): number => (x.date === y.date ? (x.account < y.account ? -1 : 1) : x.date < y.date ? -1 : 1);
const row = (date: string, account: string, balance: number, more: Partial<BalanceRow> = {}): BalanceRow => ({ date, account, name: 'Made up ' + account, balance, ...more });
const storedOf = (recs: BalanceRow[]) => recs.map((rec, i) => ({ row: i + 2, rec }));
const plan = (stored: BalanceRow[], incoming: BalanceRow[]) => planUpsert(BALANCES, storedOf(stored), stored.length + 1, incoming, keepFilled, byDate);

const stored = [row('2026-12-01', 'X1', 100), row('2026-12-01', 'X2', 200), row('2026-12-02', 'X1', 110), row('2026-12-02', 'X2', 210)];

test('the usual read: today changes in place, unchanged history days are not sent', () => {
  const p = plan(stored, [row('2026-12-01', 'X1', 100), row('2026-12-02', 'X1', 111, { todayGl: 1 }), row('2026-12-02', 'X2', 210)])!;
  expect(p.updates).toEqual([{ row: 4, cells: BALANCES.toRow(row('2026-12-02', 'X1', 111, { todayGl: 1 })) }]);
  expect(p.appends).toEqual([]);
  expect([p.inserted, p.updated, p.total]).toEqual([0, 3, 4]);
});

test('a history value keeps the gains a stored row of that day has (keepFilled)', () => {
  const withGains = [row('2026-12-01', 'X1', 100, { todayGl: 5, cash: 7 })];
  const p = plan(withGains, [row('2026-12-01', 'X1', 101)])!;
  expect(p.updates).toEqual([{ row: 2, cells: BALANCES.toRow(row('2026-12-01', 'X1', 101, { todayGl: 5, cash: 7 })) }]);
});

test('a new day goes under the last row, in date then account order', () => {
  const p = plan(stored, [row('2026-12-03', 'X2', 220), row('2026-12-03', 'X1', 120)])!;
  expect(p.updates).toEqual([]);
  expect(p.appendAt).toBe(6);
  expect(p.appends).toEqual([BALANCES.toRow(row('2026-12-03', 'X1', 120)), BALANCES.toRow(row('2026-12-03', 'X2', 220))]);
  expect([p.inserted, p.updated, p.total]).toEqual([2, 0, 6]);
});

test('a backfill before the last stored day, rows out of order or an id stored twice need the full write', () => {
  expect(plan(stored, [row('2026-11-30', 'X1', 90)])).toBeNull();
  // a new account on a day already stored sorts before the last row too
  expect(plan(stored, [row('2026-12-02', 'X0', 5)])).toBeNull();
  expect(plan([stored[2]!, stored[0]!], [row('2026-12-03', 'X1', 1)])).toBeNull();
  expect(plan([stored[0]!, stored[0]!], [row('2026-12-03', 'X1', 1)])).toBeNull();
});

test('an empty tab takes every row as new, sorted', () => {
  const p = planUpsert(BALANCES, [], 1, [row('2026-12-02', 'X1', 2), row('2026-12-01', 'X1', 1)], keepFilled, byDate)!;
  expect(p.appendAt).toBe(2);
  expect(p.appends.map((c) => c[0])).toEqual(['2026-12-01', '2026-12-02']);
});
