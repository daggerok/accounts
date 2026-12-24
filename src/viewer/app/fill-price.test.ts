/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { REALIZED_STORE } from '../../shared/fixtures/realized-store';
import type { Txn } from '../../shared/transactions';
import { closedCsv, closedView } from './closed-trader';
import { averagePrice, fillPrice, fillsOf } from './fill-price';
import { sharePrice } from './format';

const sale = (qty: number, price: number, more: Partial<Txn> = {}): Txn => ({ account: 'X00001111', date: '2026-12-18', mnemonic: '', cat: 'IA', sub: 'SL', dir: 'D', symbol: 'AAAA', qty: -qty, net: qty * price, desc: 'YOU SOLD', cancelled: false, price, ...more });
const lot = (quantity: number, proceeds: number, sold = '2026-12-18') => ({ quantity, proceeds, sold });

test('one sale of the day: its price, not the rounded proceeds', () => {
  const f = fillsOf([sale(0.05, 234.445)]);
  expect(fillPrice(f, 'X00001111', 'AAAA*', lot(0.05, 11.72))).toBe(234.445);
  expect(fillPrice(f, 'X00002222', 'AAAA', lot(0.05, 11.72))).toBeNull(); // another account
  expect(fillPrice(f, 'X00001111', 'AAAA', lot(0.05, 11.72, '2026-12-17'))).toBeNull(); // another day
});

test('a buy, a cancelled row and a row without a price are no fills', () => {
  expect(fillsOf([sale(1, 10, { sub: 'BY' }), sale(1, 10, { cancelled: true }), sale(1, 0)]).size).toBe(0);
});

test('two sales of one day: the one that gives the proceeds of the lot, else the average by shares', () => {
  const f = fillsOf([sale(10, 20), sale(30, 24)]);
  expect(fillPrice(f, 'X00001111', 'AAAA', lot(5, 100))).toBe(20);
  expect(fillPrice(f, 'X00001111', 'AAAA', lot(5, 120))).toBe(24);
  expect(fillPrice(f, 'X00001111', 'AAAA', lot(5, 113))).toBe(23);
  expect(averagePrice([])).toBeNull();
});

test('a Closed row: the average of its lots by shares, a dash while a lot has no sale; the CSV has it', () => {
  const account = { number: 'X00001111', name: 'Demo', group: 'G', type: 'Brokerage', asOf: '' };
  const f = fillsOf([sale(1, 50.505), sale(2, 40.0025)]);
  const rows = closedView(REALIZED_STORE, [account], '2026-01-01', '2026-12-19', f).rows;
  expect(rows[0]!.lots.map((l) => l.fillPrice)).toEqual([50.505, 40.0025]);
  expect(rows[0]!.fillPrice).toBeCloseTo((50.505 + 2 * 40.0025) / 3, 8);
  expect(rows[1]!.fillPrice).toBeNull();
  expect(closedCsv(rows).split('\n')[1]).toBe('AAAA,AAAA DEMO CORP,3,100,130.5,10.5,20,30.5,30.5,33.33,43.5,43.5033,Demo *1111');
  expect([sharePrice(234.445), sharePrice(37.2), sharePrice(null)]).toEqual(['$234.445', '$37.20', '--']);
});

test('a class share: `AAA B` of the closed positions finds the sale the history writes as AAAB', () => {
  const f = fillsOf([sale(1, 58.735, { symbol: 'AAAB' })]);
  expect(fillPrice(f, 'X00001111', 'AAA B', lot(1, 58.74))).toBe(58.735);
  expect(fillPrice(f, 'X00001111', 'AAA.B', lot(1, 58.74))).toBe(58.735);
  expect(fillPrice(f, 'X00001111', 'AAA', lot(1, 58.74))).toBeNull();
});
