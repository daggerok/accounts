/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { alignFlows, bucketEnd, bucketKey, candleSupport, shownInterval, toCandles, unitSeries, type CandleSource } from './candles';
import type { Point } from './history';

const P = (date: string, value: number): Point => ({ date, value });
// the plan's worked week (made-up values): previous Friday close 10,000, a 2,000 deposit on Wednesday
const WEEK = [P('2026-12-04', 10000), P('2026-12-07', 10100), P('2026-12-08', 10050), P('2026-12-09', 12150), P('2026-12-10', 12028.5), P('2026-12-11', 12269.07)];
const DEPOSIT = [{ date: '2026-12-09', net: 2000 }];

test('the Return candle of the worked week takes the deposit out', () => {
  const unit = unitSeries(WEEK, DEPOSIT);
  const want = [100, 101, 100.5, 101.5, 100.485, 102.4947];
  unit.forEach((p, i) => expect(p.value).toBeCloseTo(want[i]!, 4));
  const c = toCandles(unit, 'W', '2026-12-11')[1]!;
  expect(c.open).toBeCloseTo(100, 6);
  expect(c.high).toBeCloseTo(102.4947, 4);
  expect(c.low).toBeCloseTo(100, 6);
  expect(c.close).toBeCloseTo(102.4947, 4);
  expect(c.n).toBe(5);
  expect(c.from).toBe('2026-12-07');
  expect(c.date).toBe('2026-12-11');
});

test('the Balance candle of the same week shows the deposit as a rally', () => {
  const [first, c] = toCandles(WEEK, 'W', '2026-12-11');
  expect(first).toMatchObject({ key: '2026-11-30', open: 10000, close: 10000, n: 1 });
  expect(c).toMatchObject({ key: '2026-12-07', open: 10000, high: 12269.07, low: 10000, close: 12269.07 });
});

test('with no flows the unit price is proportional to dollars', () => {
  const unit = unitSeries(WEEK, []);
  WEEK.forEach((p, i) => expect(unit[i]!.value / unit[0]!.value).toBeCloseTo(p.value / WEEK[0]!.value, 10));
});

test('a leading zero start is dropped before bucketing and before the unit price', () => {
  const line = [P('2026-12-03', 0), ...WEEK];
  expect(toCandles(line, 'W', '2026-12-11')[0]!.open).toBe(10000);
  const unit = unitSeries(line, DEPOSIT);
  expect(unit.length).toBe(WEEK.length);
  expect(unit[0]).toEqual(P('2026-12-04', 100));
});

test('bucket keys: ISO week across a year end, quarter and year', () => {
  for (const d of ['2026-12-28', '2026-12-31', '2027-01-01', '2027-01-03']) expect(bucketKey(d, 'W')).toBe('2026-12-28');
  expect(bucketKey('2027-01-04', 'W')).toBe('2027-01-04');
  expect(bucketKey('2026-08-19', 'M')).toBe('2026-08-01');
  expect(bucketKey('2026-05-31', 'Q')).toBe('2026-04-01');
  expect(bucketKey('2026-12-31', 'Q')).toBe('2026-10-01');
  expect(bucketKey('2026-07-09', 'Y')).toBe('2026-01-01');
  expect(bucketEnd('2026-12-28', 'W')).toBe('2027-01-01');
  expect(bucketEnd('2026-02-01', 'M')).toBe('2026-02-28');
  expect(bucketEnd('2026-10-01', 'Q')).toBe('2026-12-31');
  expect(bucketEnd('2026-01-01', 'Y')).toBe('2026-12-31');
});

test('a week over a year end is one candle', () => {
  const line = [P('2026-12-28', 100), P('2026-12-31', 110), P('2027-01-01', 105), P('2027-01-04', 120)];
  const c = toCandles(line, 'W', '2027-01-20');
  expect(c.length).toBe(2);
  expect(c[0]).toMatchObject({ key: '2026-12-28', open: 100, high: 110, low: 100, close: 105, n: 3 });
  expect(c[1]).toMatchObject({ open: 105, close: 120 });
});

test('a holiday week of 4 closes is one candle; a bucket with one point has a body and no wick', () => {
  const week = [P('2026-12-07', 100), P('2026-12-08', 101), P('2026-12-09', 102), P('2026-12-10', 103), P('2026-12-21', 90)];
  const c = toCandles(week, 'W', '2027-01-01');
  expect(c.map((x) => x.n)).toEqual([4, 1]);
  expect(c[1]).toMatchObject({ open: 103, high: 103, low: 90, close: 90 });
});

test('the live flag flips after the Friday of the week', () => {
  expect(toCandles(WEEK, 'W', '2026-12-11')[1]!.live).toBe(true);
  expect(toCandles(WEEK, 'W', '2026-12-12')[1]!.live).toBe(false);
  expect(toCandles(WEEK, 'W', '2026-12-11')[0]!.live).toBe(false);
});

test('D gives no candles', () => {
  expect(toCandles(WEEK, 'D', '2026-12-11')).toEqual([]);
});

test('a weekend flow is aligned to Monday', () => {
  const line = [P('2026-12-04', 1000), P('2026-12-07', 1500), P('2026-12-08', 1510)];
  const flows = alignFlows(line, [{ date: '2026-12-05', net: 500 }]);
  expect(flows).toEqual([{ date: '2026-12-07', net: 500 }]);
  const unit = unitSeries(line, flows);
  expect(unit[1]!.value).toBeCloseTo(100, 10);
  expect(unit[2]!.value).toBeCloseTo(100 * (1510 / 1500), 10);
});

test('a 401k flow is aligned to the next month end, flows before the start or after the end are dropped', () => {
  const k401 = [P('2026-09-30', 5000), P('2026-10-31', 5600), P('2026-11-30', 5700)];
  const aligned = alignFlows(k401, [{ date: '2026-09-15', net: 1 }, { date: '2026-10-15', net: 500 }, { date: '2026-12-15', net: 9 }]);
  expect(aligned).toEqual([{ date: '2026-10-31', net: 500 }]);
  const unit = unitSeries(k401, aligned);
  expect(unit[1]!.value).toBeCloseTo(100 * (1 + 100 / 5000), 10);
});

test('a transfer between two sources cancels', () => {
  const a = [P('2026-12-07', 1000), P('2026-12-08', 500)];
  const b = [P('2026-12-07', 1000), P('2026-12-08', 1500)];
  const flows = [...alignFlows(a, [{ date: '2026-12-08', net: -500 }]), ...alignFlows(b, [{ date: '2026-12-08', net: 500 }])];
  const merged = [P('2026-12-07', 2000), P('2026-12-08', 2000)];
  expect(unitSeries(merged, flows)[1]!.value).toBeCloseTo(100, 10);
});

// support: a daily line, a month-end line and a mix, 3 years, made-up
const daily = (from: string, days: number): Point[] => {
  const out: Point[] = [];
  for (let i = 0, d = new Date(`${from}T00:00:00Z`); out.length < days; i++, d.setUTCDate(d.getUTCDate() + 1)) {
    if (d.getUTCDay() % 6 !== 0) out.push(P(d.toISOString().slice(0, 10), 1000 + i));
  }
  return out;
};
const monthEnds: Point[] = [];
for (let y = 2024; y <= 2026; y++) for (let m = 1; m <= 12; m++) monthEnds.push(P(new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10), 2000 + y + m));
const TODAY = '2026-12-07';

test('support: a daily source unlocks W M Q Y, D is always a line', () => {
  const s: CandleSource[] = [{ id: 'fid', points: daily('2023-12-01', 780) }];
  for (const i of ['W', 'M', 'Q', 'Y'] as const) expect(candleSupport(s, i, TODAY).ok).toBe(true);
  expect(candleSupport(s, 'D', TODAY)).toEqual({ ok: false, reason: 'day' });
});

test('support: month ends give Q and Y only', () => {
  const s: CandleSource[] = [{ id: 'k401', points: monthEnds }];
  expect(candleSupport(s, 'W', TODAY)).toEqual({ ok: false, reason: 'sparse', source: 'k401' });
  expect(candleSupport(s, 'M', TODAY).reason).toBe('sparse');
  expect(candleSupport(s, 'Q', TODAY).ok).toBe(true);
  expect(candleSupport(s, 'Y', TODAY).ok).toBe(true);
});

test('support: a mix offers the intersection and names the failing source', () => {
  const s: CandleSource[] = [{ id: 'fid', points: daily('2023-12-01', 780) }, { id: 'k401', points: monthEnds }];
  expect(candleSupport(s, 'M', TODAY)).toEqual({ ok: false, reason: 'sparse', source: 'k401' });
  expect(candleSupport(s, 'Q', TODAY).ok).toBe(true);
});

test('support: under 2 candles is short', () => {
  const s: CandleSource[] = [{ id: 'fid', points: daily('2026-12-01', 5) }];
  expect(candleSupport(s, 'M', TODAY)).toEqual({ ok: false, reason: 'short' });
  expect(candleSupport([], 'W', TODAY).reason).toBe('short');
});

test('shownInterval keeps a supported choice, else the nearest longer one', () => {
  expect(shownInterval('W', ['W', 'Q', 'Y'])).toBe('W');
  expect(shownInterval('W', ['Q', 'Y'])).toBe('Q');
  expect(shownInterval('M', ['Q', 'Y'])).toBe('Q');
  expect(shownInterval('Y', ['W', 'M'])).toBeNull();
});
