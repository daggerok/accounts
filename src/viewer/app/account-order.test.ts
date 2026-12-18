/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { ROWS, SIDEBAR } from '../../shared/fixtures/grid';
import type { Account } from '../../shared/model';
import { buildDataset } from '../../shared/parse';
import { glLastOf, groupsOf, moveAccount, moveChip, moveGroup, orderAccounts, sortAccounts, stepMove } from './account-order';

const ds = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: 't' });

const acct = (number: string, extra: Partial<Account> = {}): Account => ({ number, name: number, group: 'G', asOf: 't', ...extra });

test('groups in the site\'s order with their balances', () => {
  expect(groupsOf(ds).map((g) => [g.name, g.accounts.length, g.balance])).toEqual([['Investment', 1, 1525.5], ['Retirement', 1, 800]]);
});

test('my order of accounts: moved within the bar, groups stay put', () => {
  const acc = (number: string, group: string) => ({ number, name: number, group, asOf: 't' });
  const d = { ...ds, accounts: [acc('A', 'Investment'), acc('B', 'Investment'), acc('C', 'Investment'), acc('R1', 'Retirement'), acc('R2', 'Retirement')] };
  const order = moveAccount(d.accounts, 'C', 'A');
  expect(order).toEqual(['C', 'A', 'B', 'R1', 'R2']);
  expect(orderAccounts(d, order).accounts.map((a) => a.number)).toEqual(['C', 'A', 'B', 'R1', 'R2']);
  // a retirement account moved first in the list still stays in its group, after the investment ones
  expect(orderAccounts(d, ['R2', 'R1']).accounts.map((a) => a.number)).toEqual(['A', 'B', 'C', 'R2', 'R1']);
  expect(orderAccounts(d, [])).toBe(d);
  expect(sortAccounts(d.accounts, 'mine').map((a) => a.number)).toEqual(['A', 'B', 'C', 'R1', 'R2']);
  // a group moves as a whole with its accounts, keeping their own order inside
  const groups = moveGroup(['Investment', 'Retirement'], 'Retirement', 'Investment');
  expect(groups).toEqual(['Retirement', 'Investment']);
  expect(orderAccounts(d, ['R2', 'R1', 'C'], groups).accounts.map((a) => a.number)).toEqual(['R2', 'R1', 'C', 'A', 'B']);
});

test('sortAccounts puts an account with no today gain last for todayUsd', () => {
  const list = [acct('A'), acct('B', { todayGl: -5 }), acct('C', { todayGl: 7 })];
  expect(sortAccounts(list, 'todayUsd').map((a) => a.number)).toEqual(['C', 'B', 'A']);
});

test('moveGroup and moveAccount append at the end for an unknown target', () => {
  expect(moveGroup(['a', 'b', 'c'], 'a', 'gone')).toEqual(['b', 'c', 'a']);
  expect(moveAccount([acct('A'), acct('B'), acct('C')], 'A', 'gone')).toEqual(['B', 'C', 'A']);
});

test('stepMove: one place left or right through the drop-before rules, nothing past either end', () => {
  const order = ['a', 'b', 'c'];
  expect(stepMove(order, 'b', -1)).toEqual(['b', 'a']);
  expect(stepMove(order, 'b', 1)).toEqual(['c', 'b']);
  expect(moveGroup(order, ...stepMove(order, 'b', -1)!)).toEqual(['b', 'a', 'c']);
  expect(moveGroup(order, ...stepMove(order, 'b', 1)!)).toEqual(['a', 'c', 'b']);
  expect(moveGroup(order, ...stepMove(order, 'a', 1)!)).toEqual(['b', 'a', 'c']);
  expect(moveAccount([acct('A'), acct('B'), acct('C')], ...stepMove(['A', 'B', 'C'], 'C', -1)!)).toEqual(['A', 'C', 'B']);
  expect(stepMove(order, 'a', -1)).toBeNull();
  expect(stepMove(order, 'c', 1)).toBeNull();
  expect(stepMove(order, 'gone', 1)).toBeNull();
});

test('a chip moved on the strip as the owner\'s order: accounts within their group, groups whole', () => {
  const acc = (number: string, group: string) => ({ number, name: number, group, asOf: 't' });
  const d = { ...ds, accounts: [acc('A', 'Investment'), acc('B', 'Investment'), acc('R1', 'Retirement')] };
  expect(moveChip(d, 'fidelity:B', 'fidelity:A')).toEqual({ accountOrder: ['B', 'A', 'R1'] });
  expect(moveChip(d, 'group:fidelity/Retirement', 'group:fidelity/Investment')).toEqual({ groupOrder: ['Retirement', 'Investment'] });
  expect(moveChip(d, 'fidelity:A', 'group:fidelity/Retirement')).toBeNull();
});

test('glLastOf: the sorted unit of a gain column goes last, % otherwise', () => {
  expect(glLastOf('todayUsd', 'daily')).toBe('usd');
  expect(glLastOf('todayUsd', 'total')).toBe('pct');
  expect(glLastOf('totalUsd', 'total')).toBe('usd');
  expect(glLastOf('todayPct', 'daily')).toBe('pct');
  expect(glLastOf('value', 'daily')).toBe('pct');
  expect(glLastOf('beta', 'total')).toBe('pct');
});
