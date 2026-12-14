/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { securities } from './derive';
import { cashFound } from './cash-search';
import { filterRows } from '../../shared/typed-columns';
import { positionColumn } from './position-columns';

// made-up rows: a money market line (kind core) and two securities
const row = (kind: Position['kind'], symbol: string, description: string): Position => ({ account: 'A', kind, symbol, description, fields: {} });
const PS = [row('core', 'SPAXX', 'CASH HELD IN MONEY MARKET'), row('position', 'QQ', 'DEMO FUND'), row('position', 'MM', 'MONEY MARKET DEMO')];
const syms = (ps: Position[]) => ps.map((p) => p.symbol).join(' ');

test('cause: the table filters only the securities, a cash line (core) never reaches the Symbol filter', () => {
  const cols = [positionColumn('symbol')];
  // the table's own path (Positions.tsx): securities(rows) then the filter: SPAXX is not among them whatever is typed
  expect(syms(filterRows(securities(PS), cols, { symbol: 'string' }, { symbol: 'spaxx' }))).toBe('');
  expect(syms(filterRows(securities(PS), cols, { symbol: 'string' }, { symbol: 'cash' }))).toBe('');
});

test('the Symbol search finds a cash line by its ticker, by the word Cash and by its description, any case, any part', () => {
  expect(syms(cashFound(PS, { symbol: 'SPAX' }, 'Cash'))).toBe('SPAXX');
  expect(syms(cashFound(PS, { symbol: 'cash' }, 'Cash'))).toBe('SPAXX');
  expect(syms(cashFound(PS, { symbol: 'held in money' }, 'Cash'))).toBe('SPAXX');
  expect(syms(cashFound(PS, { symbol: 'qq, spaxx' }, 'Cash'))).toBe('SPAXX');
  expect(syms(cashFound(PS, { symbol: 'zzz' }, 'Cash'))).toBe('');
});

test('a cash line is found only while the Symbol filter is the only filter: other columns say nothing about cash', () => {
  expect(syms(cashFound(PS, {}, 'Cash'))).toBe('');
  expect(syms(cashFound(PS, { symbol: '' }, 'Cash'))).toBe('');
  expect(syms(cashFound(PS, { symbol: 'cash', sector: 'Energy' }, 'Cash'))).toBe('');
});

test('the Symbol filter of a security matches its description too', () => {
  const cols = [positionColumn('symbol')];
  expect(syms(filterRows(securities(PS), cols, { symbol: 'string' }, { symbol: 'money market' }))).toBe('MM');
});
