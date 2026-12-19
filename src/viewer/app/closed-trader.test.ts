/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Account } from '../../shared/model';
import { REALIZED_STORE } from '../../shared/fixtures/realized-store';
import { asClosedDate, asClosedFrame, closedCsv, closedTotals, closedView, frameRange, lastBusinessDay, lotDate, nextLotSort, previousYears, searchClosed, sortLots, DEFAULT_LOT_SORT } from './closed-trader';

const acc = (number: string, name: string): Account => ({ number, name, group: 'G', type: 'Brokerage', asOf: '2026-12-01T00:00:00Z' });
const A = acc('X00001111', 'Demo');
const B = acc('X00002222', 'Demo ROTH IRA');

test('frames: the saved value is checked, the default is YTD', () => {
  expect(asClosedFrame('lastBusinessDay')).toBe('lastBusinessDay');
  expect(asClosedFrame('year:2024')).toBe('year:2024');
  expect(asClosedFrame('year:24')).toBe('ytd');
  expect(asClosedFrame(undefined)).toBe('ytd');
  expect(asClosedDate('2026-02-03')).toBe('2026-02-03');
  expect(asClosedDate('3 Feb')).toBe('');
});

test('ranges of the frames on Saturday 2026-12-19', () => {
  const today = '2026-12-19';
  expect(frameRange('today', today)).toEqual({ from: today, to: today });
  expect(frameRange('lastBusinessDay', today)).toEqual({ from: '2026-12-18', to: '2026-12-18' });
  expect(frameRange('month', today)).toEqual({ from: '2026-12-01', to: today });
  expect(frameRange('last31', today)).toEqual({ from: '2026-11-19', to: today });
  expect(frameRange('ytd', today)).toEqual({ from: '2026-01-01', to: today });
  expect(frameRange('year:2025', today)).toEqual({ from: '2025-01-01', to: '2025-12-31' });
  expect(frameRange('custom', today, '2026-03-10', '2026-02-01')).toEqual({ from: '2026-02-01', to: '2026-03-10' }); // reversed: put right
  expect(frameRange('custom', today, '', '')).toEqual({ from: '2026-01-01', to: today });
  expect(previousYears(today)).toEqual(['2025', '2024', '2023', '2022', '2021']);
  expect(lastBusinessDay('2026-12-21')).toBe('2026-12-18'); // Monday -> Friday
  expect(lastBusinessDay('2026-12-23')).toBe('2026-12-22');
});

test('one row per account and symbol, the sums of the lots inside the range, terms of the Roth kept', () => {
  const v = closedView(REALIZED_STORE, [A, B], '2026-01-01', '2026-12-19');
  expect(v.rows.map((r) => r.symbol)).toEqual(['AAAA', 'BBBB', 'CCCC']);
  const aaaa = v.rows[0]!;
  expect(aaaa).toMatchObject({ quantity: 3, cost: 100, proceeds: 130.5, shortTerm: 10.5, longTerm: 20, total: 30.5 });
  expect(aaaa.avgCost).toBeCloseTo(33.333, 2);
  expect(v.rows[2]).toMatchObject({ longTerm: 12.25, shortTerm: 0, total: 12.25 }); // Roth: zero short term, not a dash
  expect(closedTotals(v.rows)).toEqual({ cost: 190, proceeds: 227.75, shortTerm: 5.5, longTerm: 32.25, total: 37.75 });
  // the last business day (Friday the 18th): only the lots sold that day
  const day = closedView(REALIZED_STORE, [A, B], '2026-12-18', '2026-12-18');
  expect(day.rows.map((r) => r.symbol)).toEqual(['AAAA', 'CCCC']);
  expect(day.rows[0]!.lots.length).toBe(2);
  expect(closedView(REALIZED_STORE, [B], '2026-01-01', '2026-12-19').rows.map((r) => r.symbol)).toEqual(['CCCC']);
  expect(closedView(null, [A], '2026-01-01', '2026-12-19').rows).toEqual([]);
});

test('a range over two years joins the lots of one account and symbol; a position without lots waits', () => {
  const lot = (sold: string) => ({ acquired: '2024-01-02', sold, quantity: 1, cost: 10, proceeds: 12, gain: 2, term: 'long' as const });
  const pos = (lots?: ReturnType<typeof lot>[]) => ({ symbol: 'DDDD', description: 'DDDD DEMO', cusip: '000000DD4', cost: 10, proceeds: 12, shortTerm: null, longTerm: 2, total: 2, lots });
  const acct = (p: ReturnType<typeof pos>) => ({ shortTerm: null, longTerm: 2, total: 2, washShort: null, washLong: null, positions: [p] });
  const store = { version: 1 as const, at: '', years: { '2025': { X00001111: acct(pos([lot('2025-12-30')])) }, '2026': { X00001111: acct(pos([lot('2026-01-05')])), X00002222: acct(pos()) } } };
  const v = closedView(store, [A, B], '2025-12-01', '2026-01-31');
  expect(v.rows.length).toBe(1);
  expect(v.rows[0]).toMatchObject({ quantity: 2, total: 4 });
  expect(v.pending).toBe(1);
});

test('search by symbol, description or account; lots sort by date sold or acquired', () => {
  const rows = closedView(REALIZED_STORE, [A, B], '2026-01-01', '2026-12-19').rows;
  expect(searchClosed(rows, 'etf').map((r) => r.symbol)).toEqual(['CCCC']);
  expect(searchClosed(rows, 'demo 1111').map((r) => r.symbol)).toEqual(['AAAA', 'BBBB']);
  expect(searchClosed(rows, '  ').length).toBe(3);
  const lots = rows[0]!.lots;
  expect(sortLots(lots, DEFAULT_LOT_SORT).map((l) => l.acquired)).toEqual(['2026-11-20', '2025-01-05']); // same sold date: the acquired one breaks it, newest first
  expect(sortLots(lots, { by: 'acquired', dir: 1 }).map((l) => l.acquired)).toEqual(['2025-01-05', '2026-11-20']);
  expect(nextLotSort(DEFAULT_LOT_SORT, 'sold')).toEqual({ by: 'sold', dir: 1 });
  expect(nextLotSort(DEFAULT_LOT_SORT, 'acquired')).toEqual({ by: 'acquired', dir: -1 });
  expect(lotDate('2026-05-06')).toBe('May-6-2026');
  expect(lotDate('2026-12-18')).toBe('Dec-18-2026');
});

test('the CSV has the table columns, the account tail and a Totals line', () => {
  const rows = closedView(REALIZED_STORE, [A], '2026-01-01', '2026-12-19').rows;
  const lines = closedCsv(rows).trim().split('\n');
  expect(lines[0]).toBe('Symbol,Description,Quantity,Cost,Proceeds,Short-term G/L,Long-term G/L,Total G/L,Avg Cost,Avg Proceeds,Account');
  expect(lines[1]).toBe('AAAA,AAAA DEMO CORP,3,100,130.5,10.5,20,30.5,33.33,43.5,Demo *1111');
  expect(lines.at(-1)).toBe('Totals,,,150,175.5,5.5,20,25.5,,,');
});
