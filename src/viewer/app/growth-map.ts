/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import { sliceName } from './derive';
import { typeName } from './summary';

// Holdings performance (owner 2026-12-21, after Snowball's map): the held positions grouped by one cut, each with its
// value, what it cost and its result; the size of a tile is the value, the colour the result in percent. From the positions
// the app has: Total (value over the cost basis) and Today (Fidelity's change of the day). Pure: ui/HoldingsMap.tsx draws it

export const GROUPS = ['holdings', 'sectors', 'classes'] as const;
export type Group = (typeof GROUPS)[number];
export const MAP_PERIODS = ['total', 'today'] as const;
export type MapPeriod = (typeof MAP_PERIODS)[number];
export const MAP_VIEWS = ['map', 'list'] as const;
export type MapView = (typeof MAP_VIEWS)[number];

/** the result of a tile in percent saturates at this: a tile of +15% or more is the full green, -15% or less the full red */
export const MAP_SCALE = 15;

const BY: Record<Group, (p: Position) => string | undefined> = { holdings: (p) => p.symbol, sectors: (p) => p.sector, classes: (p) => typeName(p.securityType) };

/** `pct`: null while nothing in the tile has the number (no cost basis for Total, no change of the day for Today) */
export interface Tile { key: string; name: string; description: string; value: number; gain: number | null; pct: number | null; share: number }

interface Sum { value: number; cost: number; costed: number; today: number; todayBase: number; description: string }

/**
 * The tiles of the positions by a group, largest value first. Cash and pending lines are left out (cash has no result).
 * Total: the value over the cost basis of the positions that have one; Today: the change of the day over the value a day
 * before. A position without the number adds its value to the size but nothing to the result
 */
export function tiles(ps: readonly Position[], group: Group, period: MapPeriod): Tile[] {
  const by = BY[group];
  const m = new Map<string, Sum>();
  ps.forEach((p) => {
    if (p.kind !== 'position') return;
    const key = group === 'holdings' ? p.symbol : sliceName(p, by);
    if (!key) return;
    const s = m.get(key) ?? { value: 0, cost: 0, costed: 0, today: 0, todayBase: 0, description: group === 'holdings' ? p.description : '' };
    const value = p.currentValue ?? 0;
    s.value += value;
    if (p.costBasisTotal !== undefined) { s.cost += p.costBasisTotal; s.costed += value; }
    if (p.todayGl !== undefined) { s.today += p.todayGl; s.todayBase += value - p.todayGl; }
    m.set(key, s);
  });
  const total = Array.from(m.values()).reduce((a, s) => a + s.value, 0);
  return Array.from(m, ([key, s]): Tile => {
    const gain = period === 'total' ? (s.costed > 0 ? s.costed - s.cost : null) : (s.todayBase > 0 ? s.today : null);
    const base = period === 'total' ? s.cost : s.todayBase;
    return { key, name: key, description: s.description, value: s.value, gain, pct: gain !== null && base > 0 ? (gain / base) * 100 : null, share: total > 0 ? (s.value / total) * 100 : 0 };
  }).filter((t) => t.value > 0).sort((a, b) => b.value - a.value);
}

/** how strong a tile's colour is, 0 to 1: its result against the scale */
export const strength = (pct: number | null): number => (pct === null ? 0 : Math.min(1, Math.abs(pct) / MAP_SCALE));

/** the tile's fill: the gain or the loss colour of the theme mixed into the card's, `neutral` while it has no result */
export function tileFill(pct: number | null): string {
  if (pct === null || pct === 0) return 'color-mix(in srgb, var(--muted) 30%, transparent)';
  return `color-mix(in srgb, var(${pct > 0 ? '--gain' : '--loss'}) ${Math.round(25 + strength(pct) * 65)}%, transparent)`;
}
