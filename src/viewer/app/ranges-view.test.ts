/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { ROWS, SIDEBAR } from '../../shared/fixtures/grid';
import type { Position } from '../../shared/model';
import { buildDataset } from '../../shared/parse';
import { positionColumn, sortPositions } from './position-columns';
import { allocation, positionsIn } from './derive';
import { payoutTotal, upcomingDividends } from './dividends';
import { payoutParts } from './drip';
import { cardDistance, rowDistance, near52, posIn, rangeDistance, range52Pct, range52Usd, rangePos, rangeRows, windowOf, windowPct, windowPos } from './ranges-view';

const ds = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: 't' });

test('allocation, dividends, 52-week, sort and search', () => {
  const ps = positionsIn(ds, ds.accounts);
  expect(allocation(ps, (p) => p.sector).map((s) => s.name)).toEqual(['Energy', 'Other', 'Cash']);
  expect(upcomingDividends(ps, '2026-11-20').map((p) => [p.symbol, p.shares, p.payout])).toEqual([['AAAA', 2.5, 0.63]]); // 0.25 x 2.5 shares
  expect(upcomingDividends(ps, '2026-12-13')).toEqual([]);
  expect(payoutTotal(upcomingDividends(ps, '2026-11-20'))).toBe(0.63);
  expect(payoutTotal([])).toBe(0);
  const [u] = upcomingDividends(ps, '2026-11-20');
  const parts = payoutParts(ps, ds.accounts.slice().reverse(), u!);
  expect(parts.map((x) => x.account.number)).toEqual(ds.accounts.slice().reverse().filter((a) => parts.some((x) => x.account.number === a.number)).map((a) => a.number)); // the given order
  expect(parts.reduce((x, p) => x + p.shares, 0)).toBe(u!.shares);
  expect(rangePos(ps[1]!)).toBeCloseTo(100 / 110);
  // 52w %: the same position, two stocks apart in % (low 40 high 60 at 55 vs low 10 high 90 at 70: both 75%)
  const at = (lastPrice: number, low52: number, high52: number) => ({ ...ps[1]!, lastPrice, low52, high52 });
  expect([rangePos(at(55, 40, 60)), rangePos(at(70, 10, 90))]).toEqual([0.75, 0.75]);
  expect(range52Pct(at(55, 40, 60))!.fromLow).toBeCloseTo(37.5);
  expect(range52Pct(at(55, 40, 60))!.fromHigh).toBeCloseTo(-8.333, 2);
  expect(range52Pct(at(70, 10, 90))!.fromLow).toBeCloseTo(600);
  expect(range52Pct(at(70, 10, 90))!.fromHigh).toBeCloseTo(-22.222, 2);
  expect(range52Usd(at(55, 40, 60))).toEqual({ fromLow: 15, fromHigh: -5 });
  expect(range52Usd(at(90, 10, 90))).toEqual({ fromLow: 80, fromHigh: 0 });
  expect(range52Usd({ ...ps[1]!, low52: undefined })).toBeNull();
  expect(rangeRows([at(55, 40, 60)])[0]!.fromHighUsd).toBe(-5);
  expect(range52Pct(at(5, 0, 10))!.fromLow).toBe(0); // no low above 0: nothing to measure from
  expect(range52Pct({ ...ps[1]!, high52: undefined })).toBeNull();
  expect(near52(ps, 0.1).highs.map((p) => p.symbol)).toEqual(['AAAA']);
  const [row] = rangeRows(near52(ps, 0.1).highs);
  expect(row!.pos).toBeCloseTo(100 / 110);
  expect(row!.fromHigh).toBeCloseTo((ps[1]!.lastPrice! / ps[1]!.high52! - 1) * 100);
  expect(rangeRows(ps.concat(ps)).find((r) => r.symbol === 'AAAA')!.shares).toBe(2 * ps[1]!.quantity!); // one row per symbol, shares summed
  const secs = ps.filter((p) => p.kind === 'position');
  expect(sortPositions(secs, 'todayGlPct', -1).map((p) => p.symbol)).toEqual(['AAAA', 'BBBB']);
  expect(sortPositions(ps, 'symbol', 1)[0]!.symbol).toBe('AAAA');
  // the 52-week range sorts by where the price sits in the range, not by the 52-week high; no range goes last
  const near = (symbol: string, lastPrice: number, low52: number, high52: number) => ({ ...secs[0]!, symbol, lastPrice, low52, high52 });
  const rs = [near('LOW', 110, 100, 2000), near('TOP', 95, 50, 100), near('MID', 15, 10, 20), { ...secs[0]!, symbol: 'NONE', low52: undefined, high52: undefined }];
  expect(sortPositions(rs, 'high52', -1).map((p) => p.symbol)).toEqual(['TOP', 'MID', 'LOW', 'NONE']);
  expect(sortPositions(rs, 'high52', 1).map((p) => p.symbol)).toEqual(['LOW', 'MID', 'TOP', 'NONE']);

  // a dividend rate: none ("--") is the same as 0, first going up and last going down, in the order the rows came
  const rate = (symbol: string, distRate: number | undefined) => ({ ...secs[0]!, symbol, distRate });
  const dr = [rate('NONE', undefined), rate('HIGH', 15.48), rate('ZERO', 0), rate('LOW', 0.02)];
  expect(sortPositions(dr, 'distRate', 1).map((p) => p.symbol)).toEqual(['NONE', 'ZERO', 'LOW', 'HIGH']);
  expect(sortPositions(dr, 'distRate', -1).map((p) => p.symbol)).toEqual(['HIGH', 'LOW', 'NONE', 'ZERO']);
  expect(positionColumn('distRate').text(dr[0]!)).not.toBe(positionColumn('distRate').text(dr[2]!)); // still shows "--", not 0.00%
});

test('where a price sits in a range: the 52-week one and a price range window, widened by the last price', () => {
  expect(posIn(55, 40, 60)).toBe(0.75);
  expect(posIn(30, 40, 60)).toBe(0); // under the low: at the low end
  expect(posIn(55, 60, 60)).toBeNull(); // no room between the ends
  expect(posIn(undefined, 40, 60)).toBeNull();
  const ranges = { asOf: '2026-12-04', close: 24.1, since: '2025-03-05', low: [23.3, 23.3, 23.3, 19.75, 19.75, null, null, null, null], high: [24.1, 24.8, 24.8, 24.8, 24.8, null, null, null, null], source: 'etfs' as const };
  const p: Position = { account: 'A', kind: 'position', symbol: 'BBBB', description: '', lastPrice: 24.05, ranges, fields: {} };
  expect(windowOf(p, '1M')).toEqual({ low: 23.3, high: 24.8 });
  expect(windowPos(p, '1M')).toBeCloseTo(0.5);
  expect(windowPos({ ...p, lastPrice: 25 }, '1W')).toBe(1); // a new high: the window grows to it
  expect(windowOf({ ...p, lastPrice: 23 }, '1W')).toEqual({ low: 23, high: 24.1 });
  expect(windowPos(p, '2Y')).toBeNull();
  expect(windowPos({ ...p, ranges: undefined }, '1W')).toBeNull();
});

test('a range column in percent (52W range % = the 1Y window): where the last price sits, 0 at the low, 100 at the high, null without the window', () => {
  const ranges = { asOf: '2026-12-04', close: 30, since: '2025-03-05', low: [25, 25, 22, 21, 20, null, null, null, null], high: [30, 31, 35, 38, 40, null, null, null, null], source: 'stocks' as const };
  const p: Position = { account: 'A', kind: 'position', symbol: 'CCCC', description: '', lastPrice: 30, ranges, fields: {} };
  expect(windowPct(p, '1Y')).toBeCloseTo(50); // 20..40, at 30
  expect(windowPct({ ...p, lastPrice: 20 }, '1Y')).toBe(0);
  expect(windowPct({ ...p, lastPrice: 45 }, '1Y')).toBe(100); // a new high: the year widens to it
  expect(windowPct({ ...p, lastPrice: 15 }, '1Y')).toBe(0); // a new low the same way
  // Fidelity's own 52-week low and high play no part
  expect(windowPct({ ...p, low52: 29, high52: 31 }, '1Y')).toBeCloseTo(50);
  // under a year of history, or none at all: no 1Y range
  expect(windowPct({ ...p, ranges: { ...ranges, low: [25, 25, 22, 21, null, null, null, null, null], high: [30, 31, 35, 38, null, null, null, null, null] } }, '1Y')).toBeNull();
  expect(windowPct({ ...p, ranges: undefined, low52: 20, high52: 40 }, '1Y')).toBeNull();
  expect(windowPct({ ...p, lastPrice: undefined }, '1Y')).toBeNull();
  // the other windows the same way: 1W 25..30; at or under every close of the week is 0 (the =0 filter of 1W range %)
  expect(windowPct(p, '1W')).toBe(100);
  expect(windowPct({ ...p, lastPrice: 25 }, '1W')).toBe(0);
  expect(windowPct({ ...p, lastPrice: 24 }, '1W')).toBe(0);
  expect(windowPct({ ...p, lastPrice: 27.5 }, '1W')).toBeCloseTo(50);
});

test('rangeDistance: from the high or the low, in % or in $, -- without a range', () => {
  const p = { ...positionsIn(ds, ds.accounts)[1]!, lastPrice: 55, low52: 40, high52: 60 };
  expect(rangeDistance(p, 'high', 'usd')).toBe('-$5.00');
  expect(rangeDistance(p, 'low', 'usd')).toBe('+$15.00');
  expect(rangeDistance(p, 'high', 'pct')).toBe('-8.33%');
  expect(rangeDistance(p, 'low', 'pct')).toBe('+37.50%');
  expect(rangeDistance({ ...p, low52: undefined }, 'high', 'pct')).toBe('--');
});

test('cardDistance: the % distance is in parentheses, dollars and -- stay bare', () => {
  const p = { ...positionsIn(ds, ds.accounts)[1]!, lastPrice: 55, low52: 40, high52: 60 };
  expect(cardDistance(p, 'high', 'pct')).toBe('(-8.33%)');
  expect(cardDistance(p, 'low', 'usd')).toBe('+$15.00');
  expect(cardDistance({ ...p, low52: undefined }, 'high', 'pct')).toBe('--');
});

test('rowDistance: the ⤢ table shows the same form as the card, % in parentheses, dollars and -- bare', () => {
  const p = { ...positionsIn(ds, ds.accounts)[1]!, lastPrice: 55, low52: 40, high52: 60 };
  const r = rangeRows([p])[0]!;
  expect(rowDistance(r, 'high', 'pct')).toBe(cardDistance(p, 'high', 'pct'));
  expect(rowDistance(r, 'high', 'pct')).toBe('(-8.33%)');
  expect(rowDistance(r, 'low', 'pct')).toBe('(+37.50%)');
  expect(rowDistance(r, 'low', 'usd')).toBe('+$15.00');
  expect(rowDistance(r, 'high', 'usd')).toBe('-$5.00');
});
