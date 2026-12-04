/// <reference lib="esnext" />
// Balance series of several sources as one (the scope tree plan, owner 2026-12-03: "mathematically everything should be
// correct"): Fidelity accounts have a value every day, the 401k at month ends and its last price day. A series is carried
// at its last known value until its next one; the combined line starts on the first day every series has a value; a
// period's change is worked out per series (its own start, its own deposits and withdrawals) and only then summed, the
// percents from the summed dollars, never an average of percents. Dollars are added as whole cents
import type { Point } from '../../shared/history';
import type { Flow } from './pnl';

/** one source's balance: its points (oldest first) and the money put in (plus) or taken out (minus) by day */
export interface Series { id: string; points: readonly Point[]; flows: readonly Flow[] }

const cents = (x: number): number => Math.round(x * 100);
/** dollars summed as cents, so the parts always add up to the cent */
export const sumUsd = (xs: readonly number[]): number => xs.reduce((s, x) => s + cents(x), 0) / 100;
const dayMs = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);
const daysBetween = (a: string, b: string): number => Math.round((dayMs(b) - dayMs(a)) / 86_400_000);

/** the last known point at or before a day (the value carried until the next one); null before the first */
export function pointAt(points: readonly Point[], date: string): Point | null {
  let hit: Point | null = null;
  for (const p of points) { if (p.date <= date) hit = p; else break; }
  return hit;
}

/** a day of the combined line: the sum, and the point of each series it came from (its date says how old it is) */
export interface MergedPoint extends Point { parts: Array<{ id: string; date: string; value: number }> }

/**
 * Several series as one line: from the first day every series has a value, each day any series has a point = the sum of
 * the last known values. A series with no points is left out
 */
export function mergeSeries(list: readonly Series[]): MergedPoint[] {
  const live = list.filter((s) => s.points.length > 0);
  if (!live.length) return [];
  const start = live.map((s) => s.points[0]!.date).sort().pop()!;
  const dates = Array.from(new Set(live.reduce<string[]>((all, s) => all.concat(s.points.map((p) => p.date)), []))).filter((d) => d >= start).sort();
  return dates.map((date) => {
    const parts = live.map((s) => { const p = pointAt(s.points, date)!; return { id: s.id, date: p.date, value: p.value }; });
    return { date, value: sumUsd(parts.map((p) => p.value)), parts };
  });
}

/** the change of one series over a period: from its own start to its own last point, its flows in between */
export interface SeriesChange { id: string; from: string; to: string; start: number; end: number; flows: number; weighted: number }
export interface PeriodChange { rows: SeriesChange[]; start: number; end: number; flows: number; change: number; gain: number; changePct: number | null; gainPct: number | null }

/**
 * The change of a period over several series. Per series: from its last known point at or before `from` (else its first)
 * to its last point; its deposits and withdrawals after the first of those points up to the second, each also weighed by
 * the share of the span it was in. Then the dollars are summed: change = end - start, gain = change - money put in
 * (a transfer between two shown accounts is -X and +X, so it nets to zero); change % over the start, gain % the Modified
 * Dietz way: over the start plus each flow times the share of the span it was in
 */
export function periodChange(list: readonly Series[], from: string): PeriodChange {
  const rows = list.filter((s) => s.points.length > 0).map((s): SeriesChange => {
    const a = pointAt(s.points, from) ?? s.points[0]!;
    const b = s.points[s.points.length - 1]!;
    const inside = s.flows.filter((f) => f.date > a.date && f.date <= b.date);
    const span = Math.max(1, daysBetween(a.date, b.date));
    return { id: s.id, from: a.date, to: b.date, start: a.value, end: b.value, flows: sumUsd(inside.map((f) => f.net)), weighted: inside.reduce((x, f) => x + f.net * (daysBetween(f.date, b.date) / span), 0) };
  });
  const start = sumUsd(rows.map((r) => r.start));
  const end = sumUsd(rows.map((r) => r.end));
  const flows = sumUsd(rows.map((r) => r.flows));
  const change = sumUsd([end, -start]);
  const gain = sumUsd([change, -flows]);
  const base = start + rows.reduce((x, r) => x + r.weighted, 0);
  return { rows, start, end, flows, change, gain, changePct: start > 0 ? (change / start) * 100 : null, gainPct: base > 0 ? (gain / base) * 100 : null };
}
