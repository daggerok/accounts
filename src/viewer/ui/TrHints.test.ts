/// <reference types="bun" />
/// <reference lib="esnext" />
// The TR cell tooltip formula (TrHints.ts): the terms add up to the dollars shown, the reinvested part is subtracted,
// the moved part shows only when there is one. Made-up data only (ticker DEMO, account A)
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import type { TrCell } from '../app/total-return';
import { trTitle } from './TrHints';

const withParts = (usd: number, parts: { value: number; bought: number; sold: number; income: number; reinvested: number; moved: number }): Position => {
  const cell = { usd, pct: null, base: 31, from: '2026-04-14', clamped: false, why: 'ok', parts: { start: 0, ...parts } } as unknown as TrCell;
  return { account: 'A', kind: 'position', symbol: 'DEMO', description: 'DEMO FUND', quantity: 10, currentValue: parts.value, fields: {}, tr: { All: cell } } as unknown as Position;
};
const formula = (p: Position): string => trTitle(p, 'All').split('\n')[1]!;

test('a reinvested dividend is subtracted: 30.00 - 31.00 + 1.50 + 1.50 - 1.50 = +0.50', () => {
  expect(30 - 31 + 1.5 + 1.5 - 1.5).toBe(0.5);
  const f = formula(withParts(0.5, { value: 30, bought: 31, sold: 1.5, income: 1.5, reinvested: 1.5, moved: 0 }));
  expect(f).toBe('worth now $30.00 − bought $31.00 + sold $1.50 + dividends and other payments +$1.50 − reinvested $1.50 = +$0.50');
  expect(f).not.toContain('moved');
});

test('moved shares show with their sign and add up: 30 - 31 + 0 + 0 - 0 + 2 = +1.00', () => {
  const plus = formula(withParts(1, { value: 30, bought: 31, sold: 0, income: 0, reinvested: 0, moved: 2 }));
  expect(plus).toBe('worth now $30.00 − bought $31.00 + sold $0.00 + dividends and other payments $0.00 − reinvested $0.00 + shares moved in or out at their price $2.00 = +$1.00');
  const minus = formula(withParts(-3, { value: 30, bought: 31, sold: 0, income: 0, reinvested: 0, moved: -2 }));
  expect(minus).toContain('− shares moved in or out at their price $2.00 = -$3.00');
});
