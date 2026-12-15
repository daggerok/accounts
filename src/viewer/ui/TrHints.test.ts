/// <reference types="bun" />
/// <reference lib="esnext" />
// The TR cell tooltip formula (TrHints.ts): the terms add up to the dollars shown, the reinvested part is subtracted,
// the moved part shows only when there is one. Made-up data only (ticker DEMO, account A)
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import type { TrCell } from '../app/total-return';
import { TR_HINT, trTitle } from './TrHints';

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

// PR 3 of plan personal-perf-columns (section 9): a cell not clamped starts at the close of its base day
const periodCell = (c: Partial<TrCell>): Position => ({ account: 'A', kind: 'position', symbol: 'DEMO', description: 'DEMO FUND', quantity: 12, currentValue: 1440, fields: {}, tr: { '1M': c as TrCell } } as unknown as Position);

test('a period cell names the close it starts from, and the start value is in the formula: 1440 - 1320 = +120', () => {
  const p = periodCell({ usd: 120, pct: 9.0909, base: 1320, from: '2026-11-14', clamped: false, why: 'ok', held: { shares: 12, close: 110 }, parts: { start: 1320, value: 1440, bought: 0, sold: 0, income: 0, reinvested: 0, moved: 0 } });
  const lines = trTitle(p, '1M').split('\n');
  expect(lines[0]).toBe('since the close of Nov-14-2026: 12 shares at $110.00 = $1,320.00');
  expect(lines[1]).toBe('worth now $1,440.00 − worth then $1,320.00 − bought $0.00 + sold $0.00 + dividends and other payments $0.00 − reinvested $0.00 = +$120.00');
  expect(lines[2]).toBe('over $1,320.00 of your money at work = +9.09%');
});

test('a period cell with no close says which day has none', () => {
  expect(trTitle(periodCell({ usd: null, pct: null, base: null, from: '2026-12-13', clamped: false, why: 'noClose', day: '2026-12-13' }), '1M')).toBe('no closing price for Dec-13-2026');
});

test('the header hint of a period says its span; All keeps its own words', () => {
  expect(TR_HINT('YTD', 'usd')).toStartWith('YTD total return $: your own total return in this ticker since this year began, in dollars');
  expect(TR_HINT('6MTD', 'pct')).toStartWith('6MTD/2QTD total return %: the same result since the previous quarter began (this quarter so far and the one before it) as a percent');
  expect(TR_HINT('All', 'usd')).toStartWith('All total return $: your own total return in this ticker since the first buy of the shares you still hold');
});

test('a period cell whose closes disagree with the buy prices says so', () => {
  expect(trTitle(periodCell({ usd: null, pct: null, base: null, from: '2026-11-14', clamped: false, why: 'untrusted', day: '2026-11-14' }), '1M')).toBe("this ticker's daily closes do not match your buy prices (adjusted for dividends, or not yet for a split): no start price for Nov-14-2026");
});
