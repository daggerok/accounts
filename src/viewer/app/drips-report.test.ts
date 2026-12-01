/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Account, Position } from '../../shared/model';
import { dripTable, dripsCsv } from './drips-report';

// made-up account and positions
const A: Account = { number: 'X1', name: 'Joint', group: 'Investment', balance: 0, todayGl: 0, todayGlPct: 0, asOf: '' };
const p = (symbol: string, o: Partial<Position>): Position => ({ account: 'X1', kind: 'position', symbol, description: symbol, fields: {}, exDate: '2026-12-10', payDate: '2026-12-20', ...o }) as Position;

test('the positions that do not reinvest yet: Minimal DRIP, Amount Needed, the most frequent payers first', () => {
  const ps = [
    // KO: $50, 4% quarterly -> one payment buys 0.001 share from $5 held; $3 held -> $2 needed
    p('KO', { distRate: 4, paymentFrequency: 'Quarterly', lastPrice: 50, currentValue: 3, marketCapText: 'Large cap ($300.00B)' }),
    // O: $57, 5.5% monthly -> 0.057 * 12 / 0.055 = $12.44 held; $10 held
    p('O', { distRate: 5.5, paymentFrequency: 'Monthly', lastPrice: 57, currentValue: 10, exDate: '2026-11-01' }),
    p('BIG', { distRate: 4, paymentFrequency: 'Quarterly', lastPrice: 50, currentValue: 100 }), // reinvests already
    p('NOEX', { distRate: 4, paymentFrequency: 'Quarterly', lastPrice: 50, currentValue: 1, exDate: undefined }),
  ];
  const t = dripTable(A, ps, '2026-12-01');
  expect(t.lines.map((l) => l.symbol)).toEqual(['O', 'KO']);
  const ko = t.lines[1]!;
  expect([ko.minimalDrip, ko.needed, ko.valueShares, ko.minimalShares, ko.neededShares, ko.perYear, ko.exDate, ko.marketCapText]).toEqual([5, 2, 0.06, 0.1, 0.04, 4, '2026-12-10', '300.00B']);
  expect(t.lines[0]!.exDate).toBe(''); // its ex date is behind today
  expect(t.lines[0]!.minimalDrip).toBe(12.44);
});

test('CSV with an Account column first', () => {
  const t = dripTable(A, [p('KO', { distRate: 4, paymentFrequency: 'Quarterly', lastPrice: 50, currentValue: 3 })], '2026-12-01');
  expect(dripsCsv([t])).toBe('Account,Symbol,Yield %,Value $,Minimal DRIP $,Amount Needed $,Value Shares,Minimal DRIP Shares,Amount Needed Shares,Frequency,Payments/Year,Ex. Dividend Date,Payment Date,Market cap\nJoint,KO,4.00,3.00,5.00,2.00,0.060,0.100,0.040,Quarterly,04,2026-12-10,2026-12-20,\n');
});
