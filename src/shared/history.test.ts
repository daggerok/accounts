/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { BALANCE_HISTORY_ANSWER } from './fixtures/recorded';
import { checkBalanceHistory } from './contract';
import { ALL_PERIODS, CHART_PERIODS, coversPeriod, dietzWeight, periodBefore, shortestFirst, columnsAt, nearestIndex, resampleAt, chartLevels, chartLevelsShown, periodAlias, withZeroStart, periodGain, periodLabel, periodsFor, shownPeriod, resample, valueRange, combine, mergeHistory, historyRange, parseBalanceHistory, periodSlice, type Period, type Point } from './history';

// weekdays only, like market closes, from 2025-10-15 to 2026-11-20 (a Friday), value = day number
function closes(from: string, to: string): Point[] {
  const out: Point[] = [];
  for (let d = new Date(`${from}T00:00:00Z`), n = 1; d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) out.push({ date: d.toISOString().slice(0, 10), value: 1000 + n++ });
  }
  return out;
}

test('BalanceHistory answers: US dates to ISO, sorted; junk gives nothing', () => {
  expect(parseBalanceHistory({ balHistoryDetail: { balances: [{ value: 2, date: '11/21/2026' }, { value: 1, date: '11/20/2026' }, { value: 'x', date: '11/19/2026' }] } }))
    .toEqual([{ date: '2026-11-20', value: 1 }, { date: '2026-11-21', value: 2 }]);
  expect(parseBalanceHistory(null)).toEqual([]);
  expect(parseBalanceHistory({ sysMsg: 'x' })).toEqual([]);
});

test('merge by date (new value wins) and combine accounts: each counts from its first point, gaps carried', () => {
  const h = mergeHistory({ A: [{ date: '2026-01-02', value: 10 }, { date: '2026-01-05', value: 11 }] }, { A: [{ date: '2026-01-05', value: 12 }], B: [{ date: '2026-01-05', value: 100 }, { date: '2026-01-06', value: 101 }] });
  expect(h.A).toEqual([{ date: '2026-01-02', value: 10 }, { date: '2026-01-05', value: 12 }]);
  expect(combine(h, ['A', 'B'])).toEqual([{ date: '2026-01-02', value: 10 }, { date: '2026-01-05', value: 112 }, { date: '2026-01-06', value: 113 }]);
  expect(combine(h, ['B'])).toEqual(h.B!);
  expect(combine(h, ['missing'])).toEqual([]);
});

test('only the year periods the series covers, then All; a chosen period it lacks draws All', () => {
  const years = (s: ReturnType<typeof closes>) => periodsFor(s).filter((p) => /Y$|^All$/.test(p) && p !== 'YTD');
  // about 2 years 10 months: 1Y 2Y, no 3Y 5Y 10Y
  const s = closes('2024-01-15', '2026-11-20');
  expect(years(s)).toEqual(['1Y', '2Y', 'All']);
  expect(periodsFor(s)).toContain('1D'); // the short ones stay
  expect(shownPeriod(s, '5Y')).toBe('All');
  expect(shownPeriod(s, '2Y')).toBe('2Y');
  // starts on the Monday after the 3Y start fell on a weekend: still covered
  expect(years(closes('2023-11-20', '2026-11-20'))).toEqual(['1Y', '2Y', '3Y', 'All']);
  // month ends since July 2023 (the 401k): up to 3Y
  const months = ['2023-07-31', '2024-07-31', '2025-07-31', '2026-10-31', '2026-11-27'].map((date, i) => ({ date, value: i }));
  expect(years(months)).toEqual(['1Y', '2Y', '3Y', 'All']);
  // too short to judge: every period
  expect(periodsFor([])).toHaveLength(CHART_PERIODS.length);
});

test('periods start at the right close', () => {
  const s = closes('2025-10-15', '2026-11-20'); // last = Fri 2026-11-20
  const start = (p: Period) => periodSlice(s, p)[0]!.date;
  expect(periodSlice(s, '1D').map((p) => p.date)).toEqual(['2026-11-19', '2026-11-20']);
  expect(periodSlice(s, '3D')).toHaveLength(4);
  expect(start('WTD')).toBe('2026-11-13'); // the Friday before this Monday
  expect(start('1W')).toBe('2026-11-13');
  expect(start('3W')).toBe('2026-10-30');
  expect(start('MTD')).toBe('2026-10-30'); // the last close of October
  expect(start('1M')).toBe('2026-10-20');
  expect(start('QTD')).toBe('2026-09-30');
  expect(start('1Q')).toBe('2026-08-20');
  expect(start('6M')).toBe('2026-05-20');
  expect(start('YTD')).toBe('2025-12-31');
  expect(start('1Y')).toBe('2025-11-20');
  expect(start('3Y')).toBe('2025-10-15'); // shorter history: from its first point
  expect(start('5Y')).toBe('2025-10-15');
  expect(start('10Y')).toBe('2025-10-15');
  expect(periodSlice(s, 'All')).toHaveLength(s.length); // the whole series
  expect(periodSlice(s, '2D')).toHaveLength(3);
  expect(start('2W')).toBe('2026-11-06');
  expect(start('10M')).toBe('2026-01-20');
  expect(start('11M')).toBe('2025-12-19'); // Dec 20 2025 is a Saturday
  expect(periodLabel('6M')).toBe('6M/2Q');
  expect(periodLabel('3Q')).toBe('9M/3Q');
  expect(periodLabel('3Q', true)).toBe('9M');
  expect(periodLabel('6M', true)).toBe('6M');
  expect(start('3Q')).toBe('2026-02-20'); // 9 months back
  expect(new Set(ALL_PERIODS).size).toBe(ALL_PERIODS.length);
  // month ends clamp: from Mar 31 one month back is Feb 28
  const m = closes('2026-02-02', '2026-03-31');
  expect(periodSlice(m, '1M')[0]!.date).toBe('2026-02-27'); // Feb 28 2026 is a Saturday: the close before it
});

test('resample spreads a line over n points', () => {
  expect(resample([0, 10], 3)).toEqual([0, 5, 10]);
  expect(resample([1, 2, 3, 4, 5], 3)).toEqual([1, 3, 5]);
  expect(resample([7], 2)).toEqual([7, 7]);
  expect(resample([], 4)).toEqual([]);
});

test('valueRange adds 5% of air and widens a flat line', () => {
  const a = valueRange([10, 20]);
  expect(a.min).toBeCloseTo(9.5);
  expect(a.max).toBeCloseTo(20.5);
  const f = valueRange([5, 5]);
  expect(f.min).toBeCloseTo(3.9);
  expect(f.max).toBeCloseTo(6.1);
});

test('periodAlias maps the merged periods and keeps the rest', () => {
  expect(periodAlias('2Q')).toBe('6M');
  expect(periodAlias('9M')).toBe('3Q');
  expect(periodAlias('1Y')).toBe('1Y');
});

test('a period gain sets the money put in aside: All starts from nothing', () => {
  // made-up month ends: 100 put in each month, the market adds a little
  const s = [{ date: '2025-01-31', value: 100 }, { date: '2025-02-28', value: 205 }, { date: '2025-03-31', value: 320 }];
  const flows = [{ date: '2025-01-15', net: 100 }, { date: '2025-02-15', net: 100 }, { date: '2025-03-15', net: 100 }, { date: '2025-04-15', net: 100 }];
  // All: 320 now, 300 put in up to the last point (April is after it); its period starts at the first flow, Jan 15, 75
  // days to Mar 31: the flows weigh 1, 44/75 and 16/75 of 100 = 180
  const all = periodGain(s, flows, 'All')!;
  expect(all.change).toBe(20);
  expect(all.pct).toBeCloseTo((20 / 180) * 100, 6);
  // 1M: from 205 to 320 with 100 put in on Mar 15, 16 of the 31 days before the end: 15 over 205 + 100 x 16/31
  const m = periodGain(s, flows, '1M')!;
  expect(m.change).toBe(15);
  expect(m.pct).toBeCloseTo((15 / (205 + (100 * 16) / 31)) * 100, 6);
  // money taken out is not a loss
  expect(periodGain([{ date: '2025-01-31', value: 100 }, { date: '2025-02-28', value: 60 }], [{ date: '2025-02-10', net: -50 }], '1M')!.change).toBe(10);
  expect(periodGain([s[0]!], flows, 'All')).toBeNull();
});

test('a period gain percent is Modified Dietz: each flow weighs by the days it was in (architect review FIN2)', () => {
  // made-up: 10,000 at the start of the year, 1,000 put in at each month end, 24,000 at the end: the gain 2,000 over
  // 10,000 + 1,000 x (334 + 306 + ... + 31 + 0) / 365 days = 12.88%, not 2,000 / 22,000 = 9.09%
  const year = [{ date: '2025-12-31', value: 10_000 }, { date: '2026-12-31', value: 24_000 }];
  const monthEnds = ['01-31', '02-28', '03-31', '04-30', '05-31', '06-30', '07-31', '08-31', '09-30', '10-31', '11-30', '12-31'].map((d) => ({ date: `2026-${d}`, net: 1_000 }));
  const ytd = periodGain(year, monthEnds, 'YTD')!;
  expect(ytd.change).toBe(2_000);
  expect(ytd.pct!).toBeCloseTo(12.88, 2);
  // 50,000 at the start, 50,000 put in ten days before the end, 106,000 at the end: 6,000 over 50,000 + 50,000 x 10/365
  const late = periodGain([{ date: '2025-12-31', value: 50_000 }, { date: '2026-12-31', value: 106_000 }], [{ date: '2026-12-21', net: 50_000 }], '1Y')!;
  expect(late.change).toBe(6_000);
  expect(late.pct!).toBeCloseTo(11.68, 2);
  // a withdrawal lowers the base the same way; a base of nothing or less has no percent
  const out = periodGain([{ date: '2026-01-01', value: 100 }, { date: '2026-01-11', value: 60 }], [{ date: '2026-01-06', net: -50 }], '1M')!;
  expect(out.pct!).toBeCloseTo((10 / (100 - 25)) * 100, 6);
  expect(periodGain([{ date: '2026-01-01', value: 0 }, { date: '2026-01-11', value: 5 }], [], '1M')!.pct).toBeNull();
});

test('periods go shortest first by the series last day: a to-date period moves between the fixed ones', () => {
  const s = closes('2024-01-15', '2026-11-20'); // last = Fri 2026-11-20
  const order = periodsFor(s);
  const before = (a: Period, b: Period) => expect(order.indexOf(a)).toBeLessThan(order.indexOf(b));
  // YTD starts 2025-12-31: after 10M (2026-01-20), before 11M (2025-12-19)
  before('10M', 'YTD');
  before('YTD', '11M');
  // MTD (2026-10-30) before 1M (2026-10-20); QTD (2026-09-30) before 2M (2026-09-20)
  before('MTD', '1M');
  before('QTD', '2M');
  // the same start keeps the list's order: 3M then 1Q
  before('3M', '1Q');
  expect(order[order.length - 1]).toBe('All');
  // in January YTD is the shortest after the days and weeks: before 1M
  const jan = periodsFor(closes('2024-01-15', '2026-01-09'));
  expect(jan.indexOf('YTD')).toBeLessThan(jan.indexOf('1M'));
});

test('days on a series of month ends start at the last month end, and sort among the short periods', () => {
  // made-up month ends of a 401k, the last on the last price day
  const m: Point[] = ['2026-07-31', '2026-08-31', '2026-09-30', '2026-10-31', '2026-11-27'].map((date, i) => ({ date, value: 100 + i }));
  expect(periodSlice(m, '1D')[0]!.date).toBe('2026-10-31');
  expect(periodSlice(m, '3D')[0]!.date).toBe('2026-10-31'); // not Aug 31: three points back are three months
  const order = periodsFor(m);
  expect(order.indexOf('3D')).toBeLessThan(order.indexOf('1W'));
  expect(order.indexOf('3D')).toBeGreaterThan(order.indexOf('1D'));
  expect(order.indexOf('3D')).toBeLessThan(order.indexOf('QTD'));
  // a daily series keeps n closes: Monday's 3D starts on the Wednesday before
  const d = closes('2026-11-02', '2026-11-30'); // last = Mon 2026-11-30
  expect(periodSlice(d, '3D')[0]!.date).toBe('2026-11-25');
});

test('the value lines of a chart: the highest, the middle and the lowest value; one line for a flat series', () => {
  expect(chartLevels([100, 150, 900])).toEqual([900, 500, 100]);
  expect(chartLevels([5, 5])).toEqual([5]);
  expect(chartLevels([100, 150, 900], 5)).toEqual([900, 700, 500, 300, 100]);
});

test('five value lines while their labels differ, three when the rounding repeats one', () => {
  const k = (v: number) => `$${(v / 1000).toFixed(1)}K`;
  expect(chartLevelsShown([1000, 9000], k)).toEqual([9000, 7000, 5000, 3000, 1000]);
  // 1000 to 1200: the quarters round to $1.1K twice
  expect(chartLevelsShown([1000, 1200], k)).toEqual([1200, 1100, 1000]);
  expect(chartLevelsShown([5, 5], k)).toEqual([5]);
});

/** `n` points spread evenly over a plot `w` px wide: the x grid of points one step apart */
const even = (n: number, w: number) => Array.from({ length: n }, (_, i) => (n > 1 ? (i / (n - 1)) * w : 0));

test('the x grid: sections about as wide as the value lines are apart, each wide enough for a date to its right', () => {
  // 900 px plot, value lines 150 px apart: 6 sections, 5 inner lines over 61 points; the date at the last one (750 px)
  // would reach 832 px, past the last date of the series that starts at 830 px: its line stays, its date goes
  // a wide plot: six sections by the value lines, every inner line with its date
  expect(columnsAt(even(61, 900), 900, 150)).toEqual([10, 20, 30, 40, 50]);
  // a card's 300 px plot with lines 46 px apart: 7 by the rows, but a section must hold one and a half dates and a gap
  // (117 px): two sections, one line in the middle with its date, the last date at the right edge
  expect(columnsAt(even(31, 300), 300, 46)).toEqual([15]);
  expect(columnsAt(even(5, 800), 800, 200)).toEqual([1, 2, 3]);
  // the owner's card (2026-12-03, a 360 px plot, 71 px dates): three sections, two lines, both with dates
  expect(columnsAt(even(150, 360), 360, 33, 71)).toEqual([50, 99]);
  // a line pushed by rounding so its date would touch the last date is not drawn at all, never a line without a date
  expect(columnsAt(even(4, 300), 300, 100)).toEqual([]);
  // the same on the left: a first line rounded so close to the left edge that its date would touch the first day's date
  // is not drawn (4 sections, the first line at 94 px, its date from 59 px; the first day's date ends at 70 + 12); the
  // middle section (235 px) is as near to the point at 188 as to the one at 282 and takes the earlier one
  expect(columnsAt(even(6, 470), 470, 117)).toEqual([2]);
  expect(columnsAt(even(2, 900), 900, 150)).toEqual([]);
  expect(columnsAt(even(61, 60), 60, 150)).toEqual([]);
});

test('the x grid on a time axis: each line goes to the point nearest its section, never to a crowd at the left', () => {
  // 600 px, value lines 150 px apart: 4 sections at 150, 300 and 450 px. Six points crowd the first 100 px (two values a
  // month), then one at 300 and one at 600 (a value every day stretches less): the line at 150 takes the point at 100,
  // whose date would touch the first day's date (it starts at 65 px, the first ends at 82), so it is not drawn; 300 takes
  // the point at 300; 450 is as near to 300 as to 600 and takes 300 again, which already has its line
  expect(columnsAt([0, 20, 40, 60, 80, 100, 300, 600], 600, 150)).toEqual([6]);
});

test('nearestIndex: the nearest of a sorted list, the lower one on a tie, -1 for none', () => {
  expect(nearestIndex([0, 10, 20], 4)).toBe(0);
  expect(nearestIndex([0, 10, 20], 6)).toBe(1);
  expect(nearestIndex([0, 10, 20], 5)).toBe(0);
  expect(nearestIndex([0, 10, 20], 99)).toBe(2);
  expect(nearestIndex([0, 10, 20], -5)).toBe(0);
  expect(nearestIndex([], 1)).toBe(-1);
});

test('resampleAt: equal steps of time along points that stand unevenly', () => {
  // points at 0, 0.25 and 1 of the time: 3 samples at 0, 0.5 and 1; 0.5 is a third of the way from 0.25 to 1
  expect(resampleAt([0, 0.25, 1], [0, 1, 4], 3)).toEqual([0, 2, 4]);
  // evenly placed points give the same as resample
  expect(resampleAt([0, 0.5, 1], [10, 20, 40], 5)).toEqual(resample([10, 20, 40], 5));
  expect(resampleAt([0], [7], 3)).toEqual([7, 7, 7]);
  expect(resampleAt([], [], 3)).toEqual([]);
});

test('a balance series starts at $0 the day before its first value; an empty or zero-start series stays', () => {
  expect(withZeroStart([{ date: '2025-10-15', value: 700 }, { date: '2025-10-16', value: 710 }])).toEqual([{ date: '2025-10-14', value: 0 }, { date: '2025-10-15', value: 700 }, { date: '2025-10-16', value: 710 }]);
  expect(withZeroStart([{ date: '2026-03-01', value: 5 }])[0]).toEqual({ date: '2026-02-28', value: 0 });
  expect(withZeroStart([])).toEqual([]);
  const zero = [{ date: '2025-01-02', value: 0 }, { date: '2025-01-03', value: 1 }];
  expect(withZeroStart(zero)).toBe(zero);
});

test('the shared year check and order: coversPeriod and shortestFirst', () => {
  expect(coversPeriod('2023-12-12', '2026-12-05', '3Y')).toBe(true); // a week of slack
  expect(coversPeriod('2023-12-13', '2026-12-05', '3Y')).toBe(false);
  expect(coversPeriod('2026-11-01', '2026-12-05', '6M')).toBe(true); // only year periods are checked
  expect(coversPeriod('2026-11-01', '2026-12-05', 'All')).toBe(true);
  const start: Record<string, string> = { a: '2026-01-01', b: '2026-03-01', c: '2026-01-01', All: '' };
  expect(shortestFirst(['All', 'a', 'b', 'c'], (p) => start[p]!)).toEqual(['b', 'a', 'c', 'All']); // equal starts keep the list's order
});

test('the balance charts keep exactly their periods (pinned before the year check was shared with Activity)', () => {
  const months = ['2023-07-31', '2024-07-31', '2025-07-31', '2026-10-31', '2026-11-27'].map((date, i) => ({ date, value: i }));
  const cases: Array<[Point[], string]> = [
    [closes('2026-09-01', '2026-11-20'), '1D 2D 3D WTD 1W 2W 3W MTD 1M QTD 2M 3M 1Q 4M 5M 6M 7M 8M 3Q 10M 11M YTD All'],
    [closes('2024-01-15', '2026-11-20'), '1D 2D 3D WTD 1W 2W 3W MTD 1M QTD 2M 3M 1Q 4M 5M 6M 7M 8M 3Q 10M YTD 11M 1Y 2Y All'],
    [closes('2024-01-15', '2026-01-09'), '1D 2D 3D WTD 1W MTD QTD YTD 2W 3W 1M 2M 3M 1Q 4M 5M 6M 7M 8M 3Q 10M 11M 1Y 2Y All'],
    [closes('2015-11-02', '2026-11-20'), '1D 2D 3D WTD 1W 2W 3W MTD 1M QTD 2M 3M 1Q 4M 5M 6M 7M 8M 3Q 10M YTD 11M 1Y 2Y 3Y 5Y 10Y All'],
    [months, '1D 2D 3D WTD 1W 2W 3W MTD 1M 2M 3M QTD 1Q 4M 5M 6M 7M 8M 3Q 10M 11M YTD 1Y 2Y 3Y All'],
  ];
  cases.forEach(([series, want]) => expect(periodsFor(series).join(' ')).toBe(want));
});

test('historyRange: long read without points or after a pause over 25 days, else 1M', () => {
  const at = (date: string): Point[] => [{ date: '2026-01-01', value: 1 }, { date, value: 2 }];
  expect(historyRange(undefined, '2026-11-20')).toBe('3Y');
  expect(historyRange([], '2026-11-20')).toBe('3Y');
  expect(historyRange(at('2026-11-17'), '2026-11-20')).toBe('1M'); // 3 days old
  expect(historyRange(at('2026-10-26'), '2026-11-20')).toBe('1M'); // exactly 25 days old
  expect(historyRange(at('2026-10-25'), '2026-11-20')).toBe('3Y'); // 26 days old
});

// review FT13: the parser on a recorded answer (made-up values)
test('a recorded BalanceHistory answer: oldest first, the point that is not a day and the one without a number left out and reported', () => {
  expect(parseBalanceHistory(BALANCE_HISTORY_ANSWER)).toEqual([
    { date: '2026-11-13', value: 1490.75 },
    { date: '2026-11-18', value: 1498 },
    { date: '2026-11-19', value: 1510.25 },
    { date: '2026-11-20', value: 1525.5 },
  ]);
  expect(checkBalanceHistory(BALANCE_HISTORY_ANSWER).map((f) => f.problem)).toEqual(['2 of 6 points are not { value: number, date: MM/DD/YYYY }']);
});

test('6MTD/2QTD and 9MTD/3QTD (owner 2026-12-14): in the list right before their interval, not on the balance charts yet', () => {
  expect(periodLabel('6MTD')).toBe('6MTD/2QTD');
  expect(periodLabel('9MTD')).toBe('9MTD/3QTD');
  expect(periodLabel('9MTD', true)).toBe('9MTD');
  expect(periodAlias('2QTD')).toBe('6MTD');
  expect(periodAlias('3QTD')).toBe('9MTD');
  expect(ALL_PERIODS.indexOf('6MTD') + 1).toBe(ALL_PERIODS.indexOf('6M'));
  expect(ALL_PERIODS.indexOf('9MTD') + 1).toBe(ALL_PERIODS.indexOf('3Q'));
  expect(periodsFor([])).not.toContain('6MTD');
  expect(periodsFor([])).not.toContain('9MTD');
  expect(periodsFor(closes('2015-01-02', '2026-11-20'))).not.toContain('6MTD');
});

test('periodBefore: the day a period begins, one rule for the charts and the TR columns', () => {
  const ps: Period[] = ['WTD', '1W', 'MTD', '1M', 'QTD', '1Q', '6MTD', '6M', '9MTD', '3Q', 'YTD', '1Y', 'All'];
  expect(ps.map((p) => periodBefore(p, '2026-12-14'))).toEqual(['2026-12-14', '2026-12-08', '2026-12-01', '2026-11-15', '2026-10-01', '2026-09-15', '2026-07-01', '2026-06-15', '2026-04-01', '2026-03-15', '2026-01-01', '2025-12-15', '']);
  expect(['2026-10-15', '2026-11-16'].map((d) => [periodBefore('6MTD', d), periodBefore('9MTD', d)])).toEqual([['2026-07-01', '2026-04-01'], ['2026-07-01', '2026-04-01']]);
  expect([periodBefore('6MTD', '2027-01-20'), periodBefore('9MTD', '2027-01-20')]).toEqual(['2026-10-01', '2026-07-01']);
  expect(periodBefore('3D', '2026-12-14')).toBe('');
});

test('dietzWeight: the share of the period a flow was in', () => {
  expect(dietzWeight('2026-06-14', '2025-12-14', '2026-12-14')).toBeCloseTo(183 / 365, 10);
  expect(dietzWeight('2025-12-01', '2025-12-14', '2026-12-14')).toBe(1);
});
