/// <reference types="bun" />
/// <reference lib="esnext" />
// Every name and number here is made up
import { expect, test } from 'bun:test';
import { groupActivityRows, isDefaultOrder, pendingCents } from './activity-groups';

const L = (id: string, date: string, pending: boolean, amount?: number) => ({ id, date, pending, amount });
const kinds = (rows: ReturnType<typeof L>[], drawn = 99, def = true) => groupActivityRows(rows, drawn, def).map((i) => (i.kind === 'row' ? i.row.id : i.kind === 'group' ? `G:${i.id}:${i.count}:${i.cents}` : `D:${i.date}:${i.count}:${i.cents}`));

test('default order: Pending header, its lines, Paid header, a day header per day', () => {
  const rows = [L('p1', '2026-12-14', true, 1.23), L('p2', '2026-12-14', true, 0.1), L('a', '2026-12-14', false, 0.2), L('b', '2026-12-11', false, 1), L('c', '2026-12-11', false, 2)];
  expect(kinds(rows)).toEqual(['G:pending:2:133', 'p1', 'p2', 'G:paid:3:320', 'D:2026-12-14:1:20', 'a', 'D:2026-12-11:2:300', 'b', 'c']);
});

test('no pending: no Pending header; only pending: no Paid header', () => {
  expect(kinds([L('a', '2026-12-14', false, 1)])).toEqual(['G:paid:1:100', 'D:2026-12-14:1:100', 'a']);
  expect(kinds([L('p', '2026-12-14', true, 1)])).toEqual(['G:pending:1:100', 'p']);
});

test('a chosen sort draws flat lines with no header', () => {
  const rows = [L('a', '2026-12-14', false, 1), L('p', '2026-12-14', true, 1)];
  expect(kinds(rows, 99, false)).toEqual(['a', 'p']);
  expect(isDefaultOrder(null)).toBe(true);
  expect(isDefaultOrder({ key: 'symbol' })).toBe(false);
});

test('empty input gives nothing', () => {
  expect(kinds([])).toEqual([]);
});

test('money is summed in cents: 0.10 + 0.20 is 0.30', () => {
  const rows = [L('a', '2026-12-14', false, 0.1), L('b', '2026-12-14', false, 0.2)];
  expect(kinds(rows)[0]).toBe('G:paid:2:30');
  expect(pendingCents([L('p', 'x', true, 0.1), L('q', 'x', true, 0.2), L('r', 'x', false, 5)])).toBe(30);
});

test('the cut after drawn lines never ends on a header, and headers count every line', () => {
  const rows = [L('p1', '2026-12-14', true, 1), L('a', '2026-12-14', false, 1), L('b', '2026-12-11', false, 1)];
  expect(kinds(rows, 1)).toEqual(['G:pending:1:100', 'p1']);
  expect(kinds(rows, 2)).toEqual(['G:pending:1:100', 'p1', 'G:paid:2:200', 'D:2026-12-14:1:100', 'a']);
});
