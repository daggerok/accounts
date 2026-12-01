/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { cleanPerf, parsePerf, perfChange, perfOf, perfRequest } from './performance';

// made-up answer in the shape of Fidelity's flow request (two accounts and the aggregate entity, which is skipped)
const flow = (lable: string, start: string, begin: number, end: number, dep: number, wd: number, div: number, gain: number) =>
  ({ transactionFlowFrequency: 'MONTHLY', timePeriodLable: lable, flowSummary: { startDate: start, endDate: '11/27/2026', beginBalance: begin, endBalance: end, deposits: dep, withdrawals: wd, dividends: div, interest: 0, fees: 0, marketChange: gain - div, gainLoss: gain } });
const ANSWER = {
  entityFlowDetails: [
    { entityId: 'X1', entityType: 'ACCOUNT', asOfDate: '11/27/2026', flowSummaryDetails: [flow('YTD', '01/01/2026', 100, 1300, 1100, 0, 10, 100), flow('LIFE', '10/01/2025', 0, 1300, 1200, 0, 12, 100), { ...flow('YTD', '01/01/2026', 1, 1, 1, 1, 1, 1), transactionFlowFrequency: 'QUARTERLY' }] },
    { entityId: 'X2', entityType: 'ACCOUNT', asOfDate: '11/27/2026', flowSummaryDetails: [flow('YTD', '03/01/2026', 0, 500, 600, 150, 5, 50), flow('LIFE', '03/01/2026', 0, 500, 600, 150, 5, 50)] },
    { entityId: 'DEFAULT', entityType: 'aggregate', asOfDate: '11/27/2026', flowSummaryDetails: [flow('YTD', '01/01/2026', 9, 9, 9, 9, 9, 9)] },
  ],
};

test('the flow answer per account and period, the aggregate left out, the first summary of a period kept', () => {
  const p = parsePerf(ANSWER);
  expect(p.asOf).toBe('2026-11-27');
  expect(Object.keys(p.accounts)).toEqual(['X1', 'X2']);
  expect(p.accounts.X1!.YTD).toEqual({ start: '2026-01-01', end: '2026-11-27', begin: 100, endBalance: 1300, deposits: 1100, withdrawals: 0, dividends: 10, interest: 0, fees: 0, market: 90, gain: 100 });
  expect(parsePerf(null)).toEqual({ asOf: '', accounts: {} });
});

test('the shown accounts summed; a P&L over the start plus the money put in', () => {
  const p = parsePerf(ANSWER);
  const both = perfOf(p, ['X1', 'X2'], 'YTD')!;
  expect(both.gain).toBe(150);
  expect(both.start).toBe('2026-01-01');
  const ch = perfChange(both)!;
  expect(ch.change).toBe(150);
  expect(ch.pct).toBeCloseTo((150 / (100 + 1700 - 150)) * 100, 6);
  expect(perfOf(p, ['X1', 'X3'], 'YTD')).toBeNull(); // an account without it
  expect(perfOf(p, ['X1'], '1M')).toBeNull();
  expect(perfChange(null)).toBeNull();
});

test('the request asks per account for every standard period; a stored copy is checked', () => {
  const r = perfRequest([{ number: 'X1' }]) as { entityDetails: unknown[]; isAggregate: boolean };
  expect(r.entityDetails).toEqual([{ entityType: 'account', entityId: 'X1', sourceSystemId: 'ICS' }]);
  expect(r.isAggregate).toBe(false);
  expect(cleanPerf({ asOf: 'x', accounts: {} })).toEqual({ asOf: 'x', accounts: {} });
  expect(cleanPerf('junk')).toBeUndefined();
});
