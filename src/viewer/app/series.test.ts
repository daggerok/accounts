/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Several balance series as one: carried values, the combined line, a period's change per series then summed. Made-up numbers
import { expect, test } from 'bun:test';
import { mergeSeries, periodChange, pointAt, sumUsd, type Series } from './series';

const p = (date: string, value: number) => ({ date, value });

test('the last known point at or before a day; nothing before the first', () => {
  const pts = [p('2026-10-01', 100), p('2026-10-05', 110), p('2026-10-31', 130)];
  expect(pointAt(pts, '2026-09-30')).toBeNull();
  expect(pointAt(pts, '2026-10-01')).toEqual(p('2026-10-01', 100));
  expect(pointAt(pts, '2026-10-20')).toEqual(p('2026-10-05', 110));
  expect(pointAt(pts, '2026-12-01')).toEqual(p('2026-10-31', 130));
  expect(pointAt([], '2026-10-01')).toBeNull();
});

test('dollars are added as cents: 0.1 + 0.2 is 0.3', () => {
  expect(sumUsd([0.1, 0.2])).toBe(0.3);
  expect(sumUsd([1000.005, -0.005])).toBe(1000.01);
  expect(sumUsd([])).toBe(0);
});

test('one line of a daily series and a month-end one: from the first day both have a value, the 401k carried between its points', () => {
  const daily: Series = { id: 'f1', flows: [], points: [p('2026-09-29', 90), p('2026-09-30', 95), p('2026-10-01', 100), p('2026-10-02', 101.1), p('2026-10-30', 102.2)] };
  const k: Series = { id: 'k', flows: [], points: [p('2026-09-30', 1000), p('2026-10-31', 1100)] };
  const m = mergeSeries([daily, k]);
  expect(m.map((x) => [x.date, x.value])).toEqual([['2026-09-30', 1095], ['2026-10-01', 1100], ['2026-10-02', 1101.1], ['2026-10-30', 1102.2], ['2026-10-31', 1202.2]]);
  // a hover says which day each part is from
  expect(m[2]!.parts).toEqual([{ id: 'f1', date: '2026-10-02', value: 101.1 }, { id: 'k', date: '2026-09-30', value: 1000 }]);
  expect(mergeSeries([])).toEqual([]);
  expect(mergeSeries([{ id: 'empty', points: [], flows: [] }, k]).map((x) => x.value)).toEqual([1000, 1100]);
});

test('a period: change = end - start, gain = change - money put in, the gain percent the Modified Dietz way', () => {
  // $1000 on Oct 1, $500 put in on Oct 6 (half of the 10 days), $1600 on Oct 11: change 600, gain 100 over 1000 + 500 x 0.5
  const s: Series = { id: 'a', points: [p('2026-10-01', 1000), p('2026-10-06', 1550), p('2026-10-11', 1600)], flows: [{ date: '2026-10-06', net: 500 }] };
  const c = periodChange([s], '2026-10-01');
  expect([c.start, c.end, c.flows, c.change, c.gain]).toEqual([1000, 1600, 500, 600, 100]);
  expect(c.changePct).toBeCloseTo(60);
  expect(c.gainPct).toBeCloseTo(8);
  // a flow on the start day is already in the start value: not counted again
  expect(periodChange([{ ...s, flows: [{ date: '2026-10-01', net: 500 }] }], '2026-10-01').flows).toBe(0);
});

test('per series: its own start (the last point not after the period start, else its first), its own flows; then summed', () => {
  const f: Series = { id: 'f', points: [p('2026-08-29', 2000), p('2026-09-02', 2100), p('2026-12-02', 2400)], flows: [{ date: '2026-10-15', net: 200 }] };
  // the 401k: month ends only, so its start for a period from Sep 1 is Aug 31; and its last point is a day older
  const k: Series = { id: 'k', points: [p('2026-08-31', 5000), p('2026-11-30', 6000), p('2026-12-01', 6050)], flows: [{ date: '2026-09-15', net: 400 }, { date: '2026-10-15', net: 400 }, { date: '2026-12-02', net: 400 }] };
  const c = periodChange([f, k], '2026-09-01');
  expect(c.rows.map((r) => [r.id, r.from, r.to, r.start, r.end, r.flows])).toEqual([['f', '2026-08-29', '2026-12-02', 2000, 2400, 200], ['k', '2026-08-31', '2026-12-01', 5000, 6050, 800]]);
  expect([c.start, c.end, c.flows, c.change, c.gain]).toEqual([7000, 8450, 1000, 1450, 450]);
  // the percents come from the summed dollars, never the average of each source's percent
  expect(c.changePct).toBeCloseTo((1450 / 7000) * 100);
  const average = ((periodChange([f], '2026-09-01').changePct! + periodChange([k], '2026-09-01').changePct!) / 2);
  expect(average).toBeCloseTo(20.5);
  expect(c.changePct).not.toBeCloseTo(average);
});

test('a transfer between two shown accounts nets to zero; with one of them alone it is a deposit or a withdrawal', () => {
  const a: Series = { id: 'a', points: [p('2026-10-01', 1000), p('2026-10-31', 520)], flows: [{ date: '2026-10-20', net: -500 }] };
  const b: Series = { id: 'b', points: [p('2026-10-01', 300), p('2026-10-31', 810)], flows: [{ date: '2026-10-20', net: 500 }] };
  const both = periodChange([a, b], '2026-10-01');
  expect([both.flows, both.change, both.gain]).toEqual([0, 30, 30]);
  expect(periodChange([b], '2026-10-01').flows).toBe(500);
  expect(periodChange([a], '2026-10-01').gain).toBe(20);
});

test('nothing to compare: no series, no points, no start', () => {
  expect(periodChange([], '2026-10-01')).toEqual({ rows: [], start: 0, end: 0, flows: 0, change: 0, gain: 0, changePct: null, gainPct: null });
  const zero = periodChange([{ id: 'z', points: [p('2026-10-01', 0), p('2026-10-02', 0)], flows: [] }], '2026-10-01');
  expect([zero.changePct, zero.gainPct]).toEqual([null, null]);
});
