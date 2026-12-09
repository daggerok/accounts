/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Account, Position } from '../../shared/model';
import { dripGap, dripMin } from './derive';
import { dripTable, dripsCsv } from './drips-report';

// made-up account and positions
const A: Account = { number: 'X1', name: 'Joint', group: 'Investment', balance: 0, todayGl: 0, todayGlPct: 0, asOf: '' };
const p = (symbol: string, o: Partial<Position>): Position => ({ account: 'X1', kind: 'position', symbol, description: symbol, fields: {}, exDate: '2026-12-10', payDate: '2026-12-20', ...o }) as Position;

test('the positions that do not reinvest yet: Minimal DRIP, Amount Needed, the most frequent payers first', () => {
  const ps = [
    // KO: $50, $0.50 quarterly; 0.001 share costs 5 cents: 0.05 / 0.50 + 0.001 = 0.101 share ($5.05); 0.06 held -> 0.041 ($2.05)
    p('KO', { distRate: 4, paymentFrequency: 'Quarterly', lastPrice: 50, dividendAmount: 0.5, quantity: 0.06, currentValue: 3, marketCapText: 'Large cap ($300.00B)' }),
    // O: $57, $0.26125 monthly; 6 cents: 0.06 / 0.26125 + 0.001 = 0.23067 -> 0.231 share, $13.17
    p('O', { distRate: 5.5, paymentFrequency: 'Monthly', lastPrice: 57, dividendAmount: 0.26125, quantity: 0.175, currentValue: 10, exDate: '2026-11-01' }),
    p('BIG', { distRate: 4, paymentFrequency: 'Quarterly', lastPrice: 50, dividendAmount: 0.5, quantity: 2, currentValue: 100 }), // reinvests already
    p('NOEX', { distRate: 4, paymentFrequency: 'Quarterly', lastPrice: 50, dividendAmount: 0.5, quantity: 0.02, currentValue: 1, exDate: undefined }),
    p('NODIV', { distRate: 4, paymentFrequency: 'Quarterly', lastPrice: 50, quantity: 0.02, currentValue: 1 }), // no dividend amount: no line, as on Positions
  ];
  const t = dripTable(A, ps, '2026-12-01');
  expect(t.lines.map((l) => l.symbol)).toEqual(['O', 'KO']);
  const ko = t.lines[1]!;
  expect([ko.minimalDrip, ko.needed, ko.valueShares, ko.minimalShares, ko.neededShares, ko.perYear, ko.exDate, ko.marketCapText]).toEqual([5.05, 2.05, 0.06, 0.101, 0.041, 4, '2026-12-10', '300.00B']);
  expect(t.lines[0]!.exDate).toBe(''); // its ex date is behind today
  expect([t.lines[0]!.minimalDrip, t.lines[0]!.minimalShares]).toEqual([13.17, 0.231]);
});

test('one DRIP minimum: the report gives what Positions gives (FIN4, the two worked examples)', () => {
  // made-up: $45.50, $0.2275 quarterly, 0.2 share held. 0.001 share costs $0.0455 -> 5 cents; 0.05 / 0.2275 + 0.001 =
  // 0.22078 -> Min. DRIP 0.221 share, $10.06; buy 0.021 share, $0.96 (the dividend rule of before listed no line)
  const a = p('AAA', { distRate: 2, paymentFrequency: 'Quarterly', lastPrice: 45.5, dividendAmount: 0.2275, quantity: 0.2, currentValue: 9.1 });
  const [la] = dripTable(A, [a], '2026-12-01').lines;
  expect([la!.minimalShares, la!.minimalDrip, la!.neededShares, la!.needed]).toEqual([0.221, 10.06, 0.021, 0.96]);
  expect([la!.minimalShares, la!.minimalDrip]).toEqual([dripMin(a)!.shares, dripMin(a)!.usd]);
  expect([la!.neededShares, la!.needed]).toEqual([dripGap(a)!.shares, dripGap(a)!.usd]);
  // made-up: $100.40, 6% monthly = $0.502 a payment, nothing held. 0.001 share costs $0.1004 -> 11 cents; 0.11 / 0.502 +
  // 0.001 = 0.22012 -> 0.221 share, $22.19 (the yield rule of before: 100.40 x 0.001 x 12 / 0.06 = $20.08)
  const b = p('BBB', { distRate: 6, paymentFrequency: 'Monthly', lastPrice: 100.4, dividendAmount: 0.502, quantity: 0, currentValue: 0 });
  const [lb] = dripTable(A, [b], '2026-12-01').lines;
  expect([lb!.minimalShares, lb!.minimalDrip, lb!.neededShares, lb!.needed]).toEqual([0.221, 22.19, 0.221, 22.19]);
});

test('CSV with an Account column first', () => {
  const t = dripTable(A, [p('KO', { distRate: 4, paymentFrequency: 'Quarterly', lastPrice: 50, dividendAmount: 0.5, quantity: 0.06, currentValue: 3 })], '2026-12-01');
  expect(dripsCsv([t])).toBe('Account,Symbol,Yield %,Value $,Minimal DRIP $,Amount Needed $,Value Shares,Minimal DRIP Shares,Amount Needed Shares,Frequency,Payments/Year,Ex. Dividend Date,Payment Date,Market cap\nJoint,KO,4.00,3.00,5.05,2.05,0.060,0.101,0.041,Quarterly,04,2026-12-10,2026-12-20,\n');
});
