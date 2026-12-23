/// <reference types="bun" />
/// <reference lib="esnext" />
// Display sold of Holdings performance on the made-up closed positions of the fixture (X00001111, X00002222)
import { expect, test } from 'bun:test';
import { REALIZED_STORE } from '../../shared/fixtures/realized-store';
import type { Account } from '../../shared/model';
import { soldHoldings, soldRange, soldYears } from './sold-holdings';

const account = (number: string): Account => ({ number, name: 'Demo', group: 'Investment', type: 'Brokerage', asOf: '2026-12-18T00:00:00Z' });
const both = [account('X00001111'), account('X00002222')];
const today = '2026-12-18';

test('the sales of a period: All from the first year read, Today the day, a period from the day after its base close', () => {
  expect(soldRange('all', today, ['2026', '2025'])).toEqual({ from: '2025-01-01', to: today });
  expect(soldRange('all', today, [])).toEqual({ from: today, to: today });
  expect(soldRange('today', today, ['2026'])).toEqual({ from: today, to: today });
  expect(soldRange('ytd', today, ['2026'])).toEqual({ from: '2026-01-01', to: today });
  expect(soldRange('2d', today, ['2026'])).toEqual({ from: '2026-12-17', to: today }); // Thursday and Friday
});

test('only what no shown account still holds, the last sold first, the gain over the cost', () => {
  const v = soldHoldings(REALIZED_STORE, both, ['AAAA'], 'ytd', today);
  expect(v.rows.map((r) => [r.key, r.cost, r.gain, r.sold])).toEqual([['CCCC', 40, 12.25, '2026-12-18'], ['BBBB', 50, -5, '2026-03-10']]);
  expect(v.rows[1]!.pct).toBeCloseTo(-10, 9);
  expect(soldHoldings(REALIZED_STORE, both, ['AAAA'], '1m', today).rows.map((r) => r.key)).toEqual(['CCCC']);
  expect(soldHoldings(REALIZED_STORE, [both[0]!], [], 'ytd', today).rows.map((r) => r.key)).toEqual(['AAAA', 'BBBB']);
});

test('no store: no rows, no years', () => {
  expect(soldHoldings(null, both, [], 'all', today)).toEqual({ rows: [], years: [], pending: 0 });
  expect(soldYears(REALIZED_STORE, [account('X00009999')])).toEqual([]);
});
