/// <reference lib="esnext" />
import type { Position, TrCellLike } from '../../shared/model';
import { bySymbol, sectorName, sliceName } from './derive';
import { typeName } from './summary';
import { trTotal, type TrSpan } from './total-return';

// Holdings performance (owner 2026-12-21, after Snowball's map): the held positions grouped by one cut, each with its
// value, what it cost and its result; the size of a tile is the value, the colour the result in percent. From the positions
// the app has: Today is Fidelity's change of the day; 2D to All are the total return of the owner's own shares over the
// period (app/total-return.ts, the rule of the TR columns of Positions). Pure: ui/HoldingsMap.tsx draws it

export const GROUPS = ['holdings', 'sectors', 'classes', 'currencies'] as const;
export type Group = (typeof GROUPS)[number];
// owner 2026-12-22: "Today, 2D, 3D, 5D/1W, 2W, 3W, 4W/1M, 2M, 3M, 4M/1Q, 6M/2Q, 9M/3Q, YTD, 1Y, 2Y, 3Y, 5Y, All". D counts
// trading days, W, M and Y the calendar; 3M is the quarter, 4M four months
export const MAP_PERIODS = ['today', '2d', '3d', '1w', '2w', '3w', '1m', '2m', '3m', '4m', '6m', '9m', 'ytd', '1y', '2y', '3y', '5y', 'all'] as const;
export type MapPeriod = (typeof MAP_PERIODS)[number];
/** the total return a period of the map reads (Position.tr); Today has none */
const TR_OF: Record<Exclude<MapPeriod, 'today'>, TrSpan> = { '2d': '2D', '3d': '3D', '1w': '1W', '2w': '2W', '3w': '3W', '1m': '1M', '2m': '2M', '3m': '1Q', '4m': '4M', '6m': '6M', '9m': '3Q', ytd: 'YTD', '1y': '1Y', '2y': '2Y', '3y': '3Y', '5y': '5Y', all: 'All' };
export const trPeriodOf = (p: MapPeriod): TrSpan | null => (p === 'today' ? null : TR_OF[p]);
/** the saved period: 7D reads as 1W and Total as All, their names before 2026-12-22; anything else unknown as All */
export const asMapPeriod = (v: string | undefined): MapPeriod => (v === '7d' ? '1w' : MAP_PERIODS.find((p) => p === v) ?? 'all');
export const MAP_VIEWS = ['map', 'list'] as const;
export type MapView = (typeof MAP_VIEWS)[number];

/** the result of a tile in percent saturates at this: a tile of +15% or more is the full green, -15% or less the full red */
export const MAP_SCALE = 15;

/** the group of the securities Fidelity gives no currency for: named as such, never taken for dollars */
export const NO_CURRENCY = 'No currency';
const currencyName = (p: Position): string => { const c = p.fields.currency; return typeof c === 'string' && c.trim() ? c.trim().toUpperCase() : NO_CURRENCY; };
const BY: Record<Group, (p: Position) => string | undefined> = { holdings: (p) => p.symbol, sectors: sectorName, classes: (p) => typeName(p.securityType), currencies: currencyName };

/** `pct`: null while nothing in the tile has the number (no change of the day for Today, no total return for a period) */
export interface Tile { key: string; name: string; description: string; value: number; gain: number | null; pct: number | null; share: number }

interface Sum { value: number; today: number; todayBase: number; cells: TrCellLike[]; description: string }

/**
 * The tiles of the positions by a group, largest value first. Cash and pending lines are left out (cash has no result).
 * Today: the change of the day over the value a day before; a period: the total returns of the positions (`tr`, put on by withTr) added up, over the sum of their bases. A
 * position without the number adds its value to the size but nothing to the result
 */
export function tiles(ps: readonly Position[], group: Group, period: MapPeriod): Tile[] {
  const by = BY[group];
  const tr = trPeriodOf(period);
  const m = new Map<string, Sum>();
  ps.forEach((p) => {
    if (p.kind !== 'position') return;
    const key = group === 'holdings' ? p.symbol : sliceName(p, by);
    if (!key) return;
    const s = m.get(key) ?? { value: 0, today: 0, todayBase: 0, cells: [], description: group === 'holdings' ? p.description : '' };
    const value = p.currentValue ?? 0;
    s.value += value;
    if (p.todayGl !== undefined) { s.today += p.todayGl; s.todayBase += value - p.todayGl; }
    const cell = tr ? p.tr?.[tr] : undefined;
    if (cell && cell.usd !== null) s.cells.push(cell);
    m.set(key, s);
  });
  const total = Array.from(m.values()).reduce((a, s) => a + s.value, 0);
  return Array.from(m, ([key, s]): Tile => {
    const share = total > 0 ? (s.value / total) * 100 : 0;
    if (tr) {
      // one holding keeps the percent of its own TR cell (none when almost all its money left early)
      const sum = s.cells.length === 1 ? { usd: s.cells[0]!.usd, pct: s.cells[0]!.pct } : trTotal(s.cells);
      return { key, name: key, description: s.description, value: s.value, gain: sum.usd, pct: sum.pct, share };
    }
    const known = s.todayBase > 0;
    return { key, name: key, description: s.description, value: s.value, gain: known ? s.today : null, pct: known ? (s.today / s.todayBase) * 100 : null, share };
  }).filter((t) => t.value > 0).sort((a, b) => b.value - a.value);
}

export interface PeriodGaps { of: number; missing: string[]; young: number }
/**
 * What a period does not cover: of the `of` securities, those with no number at all (`missing`, their symbols) and how many
 * were bought inside the period (`young`: counted from their first buy; none for All, which starts there for every one)
 */
export function periodGaps(ps: readonly Position[], period: MapPeriod): PeriodGaps {
  const tr = trPeriodOf(period);
  const has = (p: Position): boolean => (tr ? (p.tr?.[tr]?.usd ?? null) !== null : p.todayGl !== undefined);
  const groups = bySymbol(ps.filter((p) => p.kind === 'position' && (p.currentValue ?? 0) > 0));
  return {
    of: groups.length,
    missing: groups.filter((g) => !g.some(has)).map((g) => g[0]!.symbol),
    young: tr && tr !== 'All' ? groups.filter((g) => g.some((p) => has(p) && !!p.tr?.[tr]?.clamped)).length : 0,
  };
}

/** how strong a tile's colour is, 0 to 1: its result against the scale */
export const strength = (pct: number | null): number => (pct === null ? 0 : Math.min(1, Math.abs(pct) / MAP_SCALE));

type TileTone = 'gain' | 'loss' | 'muted';
// the tone of a tile and how much of it is mixed into the card's colour, in percent
const mixOf = (pct: number | null): { tone: TileTone; part: number } =>
  (pct === null || pct === 0 ? { tone: 'muted', part: 30 } : { tone: pct > 0 ? 'gain' : 'loss', part: Math.round(25 + strength(pct) * 65) });

/** the tile's fill: the gain or the loss colour of the theme mixed into the card's, the muted one while it has no result */
export function tileFill(pct: number | null): string {
  const { tone, part } = mixOf(pct);
  return `color-mix(in srgb, var(--${tone}) ${part}%, var(--card-bg))`;
}

export type MapTheme = 'light' | 'dark';
/** the colours of a tile in each theme, the same as in index.css (a test compares them): --gain, --loss, --muted, --card-bg */
export const TILE_COLORS: Record<MapTheme, Record<TileTone | 'card', string>> = {
  light: { gain: '#15803d', loss: '#dc2626', muted: '#62748e', card: '#ffffff' },
  dark: { gain: '#4ade80', loss: '#f87171', muted: '#90a1b9', card: '#0f172a' },
};
const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** the relative luminance of a colour, 0 black to 1 white (WCAG 2) */
export function luminance(c: readonly number[]): number {
  const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
/** the contrast of two luminances, 1 to 21 (WCAG 2) */
export const contrast = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
/** what tileFill paints in a theme, red, green and blue 0..255 */
export function tileRgb(pct: number | null, theme: MapTheme): number[] {
  const { tone, part } = mixOf(pct);
  const card = rgb(TILE_COLORS[theme].card);
  return rgb(TILE_COLORS[theme][tone]).map((v, i) => (v * part + card[i]! * (100 - part)) / 100);
}
/**
 * The text on a tile: black or white, the one that stands out more from the tile's colour (owner 2026-12-22: "colors for
 * text depends on bg"). Pure black and white on purpose: the better of the two is above 4.5:1 on any colour at all
 */
export function tileInk(pct: number | null, theme: MapTheme): '#000000' | '#ffffff' {
  const bg = luminance(tileRgb(pct, theme));
  return contrast(bg, 0) >= contrast(bg, 1) ? '#000000' : '#ffffff';
}

/** the padding of a tile and the height of a line of its text, in the text's size */
export const TILE_PAD = 3;
export const TILE_LINE = 1.2;
const SIZE_MAX = 16;
const SIZE_BOTH_MIN = 9;
const SIZE_NAME_MIN = 8;
const CLIP_SIZE = 10;
const CLIP_WIDTH = 44;
// how wide a text is, in its size: rather too wide than cut (the semibold name, the widest of the two lines)
const ems = (text: string): number => Array.from(text).reduce((s, c) => s + (/[MWmw@%ШЩЮМЖФшщюмжф]/.test(c) ? 0.95 : /[A-ZА-Я]/.test(c) ? 0.74 : /[\s.,'ilIj]/.test(c) ? 0.35 : 0.66), 0);

/** the smallest text a logo is drawn beside: under it a map of many holdings is only specks */
const LOGO_SIZE_MIN = 12;
/** whether the tile of a holding may draw its logo after the ticker: where the text is large; whether there is room, the browser knows (.ticker-fit) */
export const tileLogo = (label: { size: number } | null, holding: boolean): boolean => holding && !!label && label.size >= LOGO_SIZE_MIN;

/**
 * What a tile of `w` by `h` pixels says (owner 2026-12-22: "i can bearly see ... tickers"): the name and the result in the
 * largest size that fits, down to 9 px; too small for both, the name alone down to 8 px; a long name in a wide enough tile
 * is cut with "…"; else null, only the tooltip
 */
export function tileLabel(name: string, result: string, w: number, h: number): { size: number; result: boolean } | null {
  const room = w - 2 * TILE_PAD - 1;
  const tall = h - 2 * TILE_PAD - 1;
  const fit = (texts: readonly string[]): number => Math.min(SIZE_MAX, Math.floor(Math.min(room / Math.max(...texts.map(ems)), tall / (texts.length * TILE_LINE))));
  const both = fit([name, result]);
  if (both >= SIZE_BOTH_MIN) return { size: both, result: true };
  const alone = fit([name]);
  if (alone >= SIZE_NAME_MIN) return { size: alone, result: false };
  if (w < CLIP_WIDTH || tall < CLIP_SIZE * TILE_LINE) return null;
  return { size: CLIP_SIZE, result: tall >= 2 * CLIP_SIZE * TILE_LINE && ems(result) * CLIP_SIZE <= room };
}
