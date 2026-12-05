/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { AdpTxn } from '../../shared/adp/mykplan';
import type { PayYear, WorkforceStore } from '../../shared/adp/workforce';
import { contributionRates, rateTotal } from './contribution-rates';

// made-up numbers only (public repo)
const year = (y: string, p: Partial<PayYear>): PayYear => ({
  year: y, lastPayDate: `${y}-11-28`, payDates: 23, readPayDate: `${y}-11-28`, wages: 50_000, federalTax: 0, socialSecurityTax: 0, medicareTax: 0, stateTax: 0,
  stateDisabilityTax: 0, familyLeaveTax: 0, stateUnemploymentTax: 0, otherTaxes: 0, taxes: {}, pretax401k: 2_000, roth401k: 3_000, otherPretax: 0, asOf: '2026-12-01T00:00:00Z', ...p,
});
const store = (...years: PayYear[]): WorkforceStore => ({ version: 1, at: '2026-12-01T00:00:00Z', years, w2: [] });
const txn = (date: string, source: AdpTxn['source'], net: number, payDate = date, kind: AdpTxn['kind'] = 'contribution'): AdpTxn =>
  ({ date, payDate, fund: 'F', type: 'Contribution', kind, source, quantity: 1, price: 1, net });

test('no Workforce pay data: no rates, the line is not shown', () => {
  expect(contributionRates(null, [txn('2026-01-15', 'match', 100)], '2026-12-05')).toEqual([]);
  expect(contributionRates(store(), [], '2026-12-05')).toEqual([]);
  // a year with no wages (nothing paid yet) or no statement read
  expect(contributionRates(store(year('2026', { wages: 0 })), [], '2026-12-05')).toEqual([]);
  expect(contributionRates(store(year('2026', { readPayDate: '' })), [], '2026-12-05')).toEqual([]);
});

test('the example of the questions doc: gross $50,000, Roth $3,000, pre-tax $2,000, employer $1,750 -> 6.0%, 4.0%, 3.5%', () => {
  const rows = [txn('2026-03-02', 'match', 1_000), txn('2026-09-01', 'nec', 750), txn('2026-03-02', 'roth', 3_000)];
  const [r, ...rest] = contributionRates(store(year('2026', {})), rows, '2026-12-05');
  expect(rest).toEqual([]);
  expect(r).toEqual({ year: '2026', payDate: '2026-11-28', wages: 50_000, roth: 3_000, pretax: 2_000, employer: 1_750, rothPct: 6, pretaxPct: 4, employerPct: 3.5, journalRoth: 3_000, rothDiffers: false });
  expect(rateTotal(r!, ['roth', 'pretax', 'employer'])).toEqual({ dollars: 6_750, pct: 13.5 });
  // the money sources hidden in the navbar leave the total
  expect(rateTotal(r!, ['employer'])).toEqual({ dollars: 1_750, pct: 3.5 });
  expect(rateTotal(r!, [])).toEqual({ dollars: 0, pct: 0 });
});

test('the employer of the same year up to the statement pay date, by the paycheck the contribution came from', () => {
  const rows = [
    txn('2026-11-28', 'match', 10, '2026-11-28'), // that pay date: in
    txn('2026-12-01', 'match', 20, '2026-11-28'), // credited later for that paycheck: in
    txn('2026-12-12', 'match', 40, '2026-12-12'), // a later paycheck than the statement: out
    txn('2025-12-31', 'match', 80, '2025-12-31'), // the year before: out
    txn('2026-01-03', 'match', 160, '2025-12-31'), // credited in January for a December paycheck: the year before
    txn('2026-02-02', '', 320, ''), // no paycheck day: its own day, an employer's source with no name
    txn('2026-02-02', 'match', 640, '', 'dividend'), // not a contribution
    txn('2026-02-02', 'pretax', 1_280), // the employee's own money
  ];
  const [r] = contributionRates(store(year('2026', {})), rows, '2026-12-05');
  expect(r!.employer).toBe(350);
  expect(r!.employerPct).toBeCloseTo(0.7, 10);
});

test('dollars from cents, the percent from the summed dollars', () => {
  // three payments of $0.10 in floating point are $0.30, not 0.30000000000000004
  const rows = [txn('2026-01-15', 'match', 0.1), txn('2026-02-15', 'match', 0.1), txn('2026-03-15', 'match', 0.1)];
  const [r] = contributionRates(store(year('2026', { wages: 100, roth401k: 0.07, pretax401k: 0.2 })), rows, '2026-12-05');
  expect(r!.employer).toBe(0.3);
  expect(r!.employerPct).toBeCloseTo(0.3, 10);
  expect(rateTotal(r!, ['roth', 'pretax', 'employer'])).toEqual({ dollars: 0.57, pct: 0.57 });
});

test('the current year and, when read, the year before, the newest first; older years are not shown', () => {
  const pay = store(year('2024', { wages: 30_000 }), year('2025', { wages: 40_000, roth401k: 2_000 }), year('2026', {}));
  expect(contributionRates(pay, [], '2026-12-05').map((r) => [r.year, r.rothPct])).toEqual([['2026', 6], ['2025', 5]]);
  // early in a year with no statement of it yet: the year before alone
  expect(contributionRates(store(year('2025', { wages: 40_000, roth401k: 2_000 })), [], '2026-01-05').map((r) => r.year)).toEqual(['2025']);
});

test('the Roth of ADP and of the mykplan history to the same pay date: more than $1 apart is noted', () => {
  const pay = store(year('2026', { roth401k: 3_000 }));
  const roth = (net: number) => [txn('2026-03-02', 'roth', net), txn('2026-12-12', 'roth', 999)]; // the later paycheck never counts
  expect(contributionRates(pay, roth(2_999), '2026-12-05')[0]!.rothDiffers).toBe(false); // $1.00 apart: not noted
  expect(contributionRates(pay, roth(3_001), '2026-12-05')[0]!.rothDiffers).toBe(false);
  const off = contributionRates(pay, roth(2_998.99), '2026-12-05')[0]!;
  expect(off.rothDiffers).toBe(true);
  expect(off.journalRoth).toBe(2_998.99);
  // no Roth in the history at all while ADP has some (the history not read that far yet): noted
  expect(contributionRates(pay, [], '2026-12-05')[0]!.rothDiffers).toBe(true);
});
