/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Line | Candles rules of a balance chart (plan accounts-candles-plan, 2026-12-07). Made-up values only
import { beforeAll, expect, test } from 'bun:test';
import { addDays } from '../../shared/dates';
import type { Point } from '../../shared/history';
import { buildCandles, candleChange, candleLine, candleState, changePct, drawable, firstOnOrAfter, onScaleOf, periodStart, supportHint, withOwnCounts, type FlowSource } from './candle-view';
import { PICK_DEFAULTS, type ChartPick } from './chart-pick';
import { lang, loadRu } from './i18n';
import { mergeSeries } from './series';

beforeAll(() => loadRu()); // the Russian lines are a chunk of their own

const TODAY = '2026-12-07';
/** a close every weekday from `from` to `to`, rising by 1 a day from `start` */
function daily(from: string, to: string, start = 1000): Point[] {
  const out: Point[] = [];
  for (let d = from, v = start; d <= to; d = addDays(d, 1)) {
    const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (wd !== 0 && wd !== 6) out.push({ date: d, value: v++ });
  }
  return out;
}
/** the 401k as stored today: the month ends of 2026 and the last price day of the open month */
const MONTH_ENDS: Point[] = ['01-30', '02-27', '03-31', '04-30', '05-29', '06-30', '07-31', '08-31', '09-30', '10-30', '11-30', '12-04']
  .map((d, i) => ({ date: `2026-${d}`, value: 500 + i * 10 }));
const FIDELITY: FlowSource = { id: 'Fidelity', points: daily('2026-01-02', '2026-12-04'), flows: [] };
const K401: FlowSource = { id: 'ADP 401k', points: MONTH_ENDS, flows: [] };
const pick = (p: Partial<ChartPick>): ChartPick => ({ ...PICK_DEFAULTS.period, ...p });

test('daily closes: W M Q supported, Y short inside one year; Candles drawn in the chosen interval', () => {
  const s = candleState([FIDELITY], pick({ view: 'candles', interval: 'M' }), TODAY);
  expect(s.support.D).toEqual({ ok: false, reason: 'day' });
  expect([s.support.W.ok, s.support.M.ok, s.support.Q.ok]).toEqual([true, true, true]);
  expect(s.support.Y).toEqual({ ok: false, reason: 'short' });
  expect(s.interval).toBe('M');
  expect(s.thin).toBeNull();
  expect(s.view).toBe('candles');
  expect(s.off).toBeNull();
});

test('a saved Y with no longer interval supported draws the longest supported shorter one; the Line pick draws the line', () => {
  expect(candleState([FIDELITY], pick({ view: 'candles', interval: 'Y' }), TODAY).interval).toBe('Q');
  expect(candleState([FIDELITY], pick({ view: 'line', interval: 'W' }), TODAY).view).toBe('line');
});

test('month ends: W and M sparse but drawn as picked, the reason kept for the hint; Q honest; the mix the same', () => {
  // owner 2026-12-07: "interval must be properly working": a W click draws W, with the hint why candles hold one close
  const k = candleState([K401], pick({ view: 'candles', interval: 'W' }), TODAY);
  expect(k.support.W).toEqual({ ok: false, reason: 'sparse', source: 'ADP 401k' });
  expect(k.support.M).toEqual({ ok: false, reason: 'sparse', source: 'ADP 401k' });
  expect(k.interval).toBe('W');
  expect(k.thin).toEqual({ ok: false, reason: 'sparse', source: 'ADP 401k' });
  expect(k.view).toBe('candles');
  const q = candleState([K401], pick({ view: 'candles', interval: 'Q' }), TODAY);
  expect([q.interval, q.thin]).toEqual(['Q', null]);
  const mix = candleState([FIDELITY, K401], pick({ view: 'candles', interval: 'W' }), TODAY);
  expect(mix.support.W.source).toBe('ADP 401k');
  expect(mix.interval).toBe('W');
  expect(drawable(mix.support.W)).toBe(true);
});

test('no interval with two candles: Candles off with the first reason, the saved pick drawn as the line', () => {
  // two closes in one week: every interval has a single bucket
  const short: FlowSource = { id: 'ADP 401k', points: [{ date: '2026-12-01', value: 500 }, { date: '2026-12-02', value: 510 }], flows: [] };
  const s = candleState([short], pick({ view: 'candles', interval: 'Q' }), TODAY);
  expect(s.interval).toBeNull();
  expect(s.view).toBe('line');
  expect(s.off).toEqual({ interval: 'W', support: { ok: false, reason: 'short' } });
  expect(s.support.Q.reason).toBe('short');
  // two month ends: W and M can be drawn (sparse), Q and Y cannot; a saved Q draws the longest shorter one, M
  const months: FlowSource = { id: 'ADP 401k', points: [{ date: '2026-10-30', value: 500 }, { date: '2026-11-30', value: 510 }], flows: [] };
  expect(candleState([months], pick({ view: 'candles', interval: 'Q' }), TODAY).interval).toBe('M');
  // nothing at all: short everywhere
  expect(candleState([{ id: 'Fidelity', points: [] }], pick({}), TODAY).off!.support.reason).toBe('short');
});

test('the hints in both languages', () => {
  lang.set('en');
  expect(supportHint({ ok: false, reason: 'short' }, 'Y')).toBe('Not enough history for candles');
  expect(supportHint({ ok: false, reason: 'sparse', source: 'ADP 401k' }, 'W')).toBe('ADP 401k has fewer than two values per week');
  expect(supportHint({ ok: false, reason: 'sparse', source: 'Fidelity' }, 'M')).toBe('Fidelity has fewer than two values per month');
  lang.set('ru');
  expect(supportHint({ ok: false, reason: 'sparse', source: 'ADP 401k' }, 'Q')).toBe('У ADP 401k меньше двух значений за квартал');
  lang.set('en');
});

test('Return line: the plan worked week, the deposit taken out; Balance: the dollars as they are', () => {
  const week = [{ date: '2026-12-04', value: 10000 }, { date: '2026-12-07', value: 10100 }, { date: '2026-12-08', value: 10050 }, { date: '2026-12-09', value: 12150 }, { date: '2026-12-10', value: 12028.5 }, { date: '2026-12-11', value: 12269.07 }];
  // a Saturday deposit would land on Monday; this one is on Wednesday itself
  const src: FlowSource = { id: 'Fidelity', points: week, flows: [{ date: '2026-12-09', net: 2000 }] };
  const unit = candleLine(week, [src], 'return');
  expect(unit[unit.length - 1]!.value).toBeCloseTo(102.4947, 4);
  expect(candleLine(week, [src], 'balance')).toEqual(week);
  const [, c] = buildCandles(week, [src], 'return', 'W', '2026-12-11');
  expect(c!.live).toBe(true);
  expect(c!.open).toBeCloseTo(100, 6);
  expect(candleChange(c!)).toBeCloseTo(2.4947, 3);
  expect(candleChange({ open: 0, close: 5 })).toBeNull();
});

test('a transfer between two shown sources cancels in the Return line', () => {
  const a: FlowSource = { id: 'A', points: [{ date: '2026-12-01', value: 1000 }, { date: '2026-12-02', value: 500 }, { date: '2026-12-03', value: 510 }], flows: [{ date: '2026-12-02', net: -500 }] };
  const b: FlowSource = { id: 'B', points: [{ date: '2026-12-01', value: 1000 }, { date: '2026-12-02', value: 1500 }, { date: '2026-12-03', value: 1530 }], flows: [{ date: '2026-12-02', net: 500 }] };
  const merged = mergeSeries([a, b]);
  const unit = candleLine(merged, [a, b], 'return');
  expect(unit.map((p) => p.value)).toEqual([100, 100, 102]);
});

test('a mixed candle counts the fewest own closes of its sources', () => {
  const merged = mergeSeries([FIDELITY, K401]);
  const q = withOwnCounts(buildCandles(merged, [FIDELITY, K401], 'balance', 'Q', TODAY), [FIDELITY, K401], 'Q');
  // Q2 2026: three month ends of the 401k against about 64 Fidelity closes
  expect(q.find((c) => c.key === '2026-04-01')!.n).toBe(3);
  // one source keeps the count of its line
  const one = buildCandles(FIDELITY.points, [FIDELITY], 'balance', 'M', TODAY);
  expect(withOwnCounts(one, [FIDELITY], 'M')).toEqual(one);
});

test('the candles of a period: closes on or after its first day, at least two', () => {
  const m = buildCandles(FIDELITY.points, [FIDELITY], 'balance', 'M', TODAY);
  expect(m.length).toBe(12);
  expect(periodStart(m, null)).toBe(0);
  // June is the sixth month: from index 5 to December
  expect(m[periodStart(m, '2026-06-01')]!.key).toBe('2026-06-01');
  expect(periodStart(m, '2026-06-01')).toBe(5);
  // 1M with M candles: back to the last two
  expect(periodStart(m, '2026-11-09')).toBe(10);
  expect(m.slice(periodStart(m, '2026-11-09')).map((c) => c.key)).toEqual(['2026-11-01', '2026-12-01']);
  // a start after the last close: the last two
  expect(periodStart(m, '2027-01-01')).toBe(10);
  // the live bucket of December is the last one
  expect(m[m.length - 1]!.live).toBe(true);
});

test('W or M kept off by the 401k while its daily table is read says how far the read is', () => {
  const sparse = { ok: false, reason: 'sparse' as const, source: 'ADP 401k' };
  const progress = { source: 'ADP 401k', done: 120, total: 900 };
  expect(supportHint(sparse, 'W', progress)).toBe('401k daily balances: 120 of 900 days read');
  expect(supportHint(sparse, 'M', progress)).toBe('401k daily balances: 120 of 900 days read');
  // Q, another source, or a table read in full: the usual words
  expect(supportHint({ ...sparse }, 'Q', progress)).toBe('ADP 401k has fewer than two values per quarter');
  expect(supportHint({ ...sparse, source: 'Fidelity' }, 'W', progress)).toBe('Fidelity has fewer than two values per week');
  expect(supportHint(sparse, 'W', { ...progress, done: 900 })).toBe('ADP 401k has fewer than two values per week');
  lang.set('ru');
  expect(supportHint(sparse, 'W', progress)).toBe('Дневные балансы 401k: прочитано 120 из 900 дней');
  lang.set('en');
});

test('changePct: a value against the first point shown, in percent; no base, no number', () => {
  expect(changePct(110, 100)).toBeCloseTo(10, 10);
  expect(changePct(95, 100)).toBeCloseTo(-5, 10);
  expect(changePct(100, 100)).toBe(0);
  expect(changePct(5, 0)).toBeNull();
  expect(changePct(Number.NaN, 100)).toBeNull();
});

test('firstOnOrAfter: the chosen period starts at its first point, also on a line that starts later (a unit line drops the zero start)', () => {
  const pts: Point[] = [{ date: '2026-01-05', value: 100 }, { date: '2026-01-07', value: 101 }, { date: '2026-01-09', value: 99 }];
  expect(firstOnOrAfter(pts, '2026-01-06')).toBe(1);
  expect(firstOnOrAfter(pts, '2026-01-01')).toBe(0);
  expect(firstOnOrAfter(pts, '2026-02-01')).toBe(0);
  expect(firstOnOrAfter(pts, null)).toBe(0);
});

test('a second line is drawn from the first value of the main one; other days or no start give none', () => {
  const at = (date: string, value: number) => ({ date, value });
  const main = [at('2026-01-02', 50), at('2026-01-05', 60)];
  expect(onScaleOf(main, [at('2026-01-02', 400), at('2026-01-05', 440)]).map((v) => Math.round(v * 1e6) / 1e6)).toEqual([50, 55]);
  expect(onScaleOf(main, [at('2026-01-02', 400)])).toEqual([]);
  expect(onScaleOf(main, [at('2026-01-02', 400), at('2026-01-06', 440)])).toEqual([]);
  expect(onScaleOf(main, [at('2026-01-02', 0), at('2026-01-05', 440)])).toEqual([]);
});
