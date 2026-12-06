/// <reference types="bun" />
/// <reference lib="esnext" />
// The Activity columns (owner 2026-12-06: "add Dist Yield % column in between Qualified and Paid"). Every name and
// number here is made up
import { expect, test } from 'bun:test';
import { COLS } from './Activity';

type Row = Parameters<ReturnType<typeof COLS>[number]['text']>[0];
const row = (o: Partial<Row>): Row => ({ id: 'x', account: 'T1', date: '2026-11-27', symbol: 'AAA', name: 'DEMO FUND', kind: 'dividend', amount: 1, accountName: 'Demo', tax: 'yes', ...o } as Row);

test('Dist. yield % stands between Qualified and Paid', () => {
  const keys = COLS([]).map((c) => c.key);
  expect(keys.slice(keys.indexOf('qualified'), keys.indexOf('qualified') + 3)).toEqual(['qualified', 'distYield', 'amount']);
});

test('Dist. yield % shows the rate, "--" without one, and that sorts as 0', () => {
  const col = COLS([]).find((c) => c.key === 'distYield')!;
  expect(col.text(row({ distYield: 4.25 }))).toBe('4.25%');
  expect(col.text(row({}))).toBe('--');
  expect(col.value?.(row({}))).toBe(0);
  expect(col.value?.(row({ distYield: 0 }))).toBe(0);
  expect(col.value?.(row({ distYield: 7.5 }))).toBe(7.5);
});

test('Security type stands right after Type: Stock, Fund, "--" for a ticker not held', () => {
  const cols = COLS([]);
  const keys = cols.map((c) => c.key);
  expect(keys[keys.indexOf('kind') + 1]).toBe('security');
  const col = cols.find((c) => c.key === 'security')!;
  expect([col.text(row({ security: 'stock' })), col.text(row({ security: 'fund' })), col.text(row({}))]).toEqual(['Stock', 'Fund', '--']);
});
