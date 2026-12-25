/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Position } from '../../shared/model';
import type { TrCellLike } from '../../shared/model';
import { MAP_SCALE, NO_CURRENCY, TILE_COLORS, TILE_LINE, TILE_PAD, asMapPeriod, contrast, luminance, periodGaps, strength, tileFill, tileInk, tileLabel, tileLogo, tileRgb, tiles, type MapTheme } from './growth-map';
import { PILL_PERIODS, trPeriodOf } from './pill-periods';

const pos = (symbol: string, extra: Partial<Position>): Position => ({ account: 'X00001111', kind: 'position', symbol, description: `Demo ${symbol}`, fields: {}, ...extra } as Position);
const ps: Position[] = [
  pos('AAAA', { currentValue: 1200, costBasisTotal: 1000, todayGl: 12, sector: 'Technology', securityType: 'Equity' }),
  pos('AAAA', { account: 'X00002222', currentValue: 800, costBasisTotal: 1000, todayGl: -8, sector: 'Technology', securityType: 'Equity' }),
  pos('BBBB', { currentValue: 500, costBasisTotal: 400, securityType: 'Exchange Traded' }),
  pos('CCCC', { currentValue: 100 }),
  { ...pos('SPAXX', { currentValue: 700 }), kind: 'core' } as Position,
  { ...pos('PEND', { currentValue: 50 }), kind: 'pending' } as Position,
];

test('holdings: the same symbol of two accounts is one tile; cash and pending are left out; largest first', () => {
  const t = tiles(ps, 'holdings', 'today');
  expect(t.map((x) => x.key)).toEqual(['AAAA', 'BBBB', 'CCCC']);
  expect(t[0]).toMatchObject({ value: 2000, gain: 4 });
  expect(t[2]).toMatchObject({ gain: null, pct: null });
  expect(t.reduce((s, x) => s + x.share, 0)).toBeCloseTo(100, 9);
});

test('today: the change of the day over the value a day before; none where Fidelity gave no change', () => {
  const t = tiles(ps, 'holdings', 'today');
  expect(t[0]!.gain).toBe(4);
  expect(t[0]!.pct).toBeCloseTo((4 / 1996) * 100, 9);
  expect(t[1]!.pct).toBeNull();
});

test('sectors and classes group the positions; a fund without a sector is Funds, the rest Other', () => {
  expect(tiles(ps, 'sectors', 'today').map((x) => [x.key, x.value])).toEqual([['Technology', 2000], ['Funds', 500], ['Other', 100]]);
  expect(tiles(ps, 'classes', 'today').map((x) => x.key)).toEqual(['Equity', 'ETF', 'Other']);
});

test('the colour strength saturates at 15% and green and red are the theme colours', () => {
  expect(strength(7.5)).toBe(0.5);
  expect(strength(-40)).toBe(1);
  expect(strength(null)).toBe(0);
  expect(tileFill(10)).toContain('var(--gain)');
  expect(tileFill(-10)).toContain('var(--loss)');
  expect(tileFill(null)).toContain('var(--muted)');
  expect(tileFill(15)).not.toBe(tileFill(3));
});

const THEMES: MapTheme[] = ['light', 'dark'];
const inkOf = (pct: number | null, theme: MapTheme) => luminance(tileInk(pct, theme) === '#ffffff' ? [255, 255, 255] : [0, 0, 0]);

test('the text of a tile is readable on every shade of the scale in both themes: at least 4.5:1', () => {
  const steps: (number | null)[] = [null];
  for (let p = -MAP_SCALE - 5; p <= MAP_SCALE + 5; p += 0.1) steps.push(Math.round(p * 10) / 10);
  THEMES.forEach((theme) => steps.forEach((p) => {
    const ratio = contrast(luminance(tileRgb(p, theme)), inkOf(p, theme));
    if (ratio < 4.5) throw new Error(`${theme} ${p}: ${ratio}`);
  }));
  // the bright green of the dark theme takes black, its darkest shade white; the light theme's shades all take black
  expect(tileInk(15, 'dark')).toBe('#000000');
  expect(tileInk(1, 'dark')).toBe('#ffffff');
  expect(tileInk(15, 'light')).toBe('#000000');
  expect(tileInk(1, 'light')).toBe('#000000');
  expect(contrast(1, 0)).toBe(21);
});

test('the colours of the rule are the ones of index.css', () => {
  const css = readFileSync(join(__dirname, '..', 'index.css'), 'utf8');
  const theme = (sel: string) => { const at = css.indexOf(`${sel} { --gain:`); return css.slice(at, css.indexOf('}', at)); };
  (['light', 'dark'] as const).forEach((name) => {
    const block = theme(name === 'light' ? ':root' : ':root.dark');
    const c = TILE_COLORS[name];
    expect(block).toContain(`--gain: ${c.gain};`);
    expect(block).toContain(`--loss: ${c.loss};`);
    expect(block).toContain(`--card-bg: ${c.card};`);
  });
});

test('a tile says the name and the result while they fit, then the name alone, a long name cut, then nothing', () => {
  expect(tileLabel('AAAA', '+12.34%', 400, 300)).toEqual({ size: 16, result: true });
  const mid = tileLabel('AAAA', '+12.34%', 60, 40)!;
  expect(mid.result).toBe(true);
  expect(mid.size).toBeGreaterThanOrEqual(9);
  expect(mid.size).toBeLessThan(16);
  expect(2 * mid.size * TILE_LINE + 2 * TILE_PAD).toBeLessThanOrEqual(40);
  expect(tileLabel('AAAA', '+12.34%', 38, 24)).toEqual({ size: 10, result: false });
  expect(tileLabel('A', '+1.00%', 16, 18)).toMatchObject({ result: false });
  expect(tileLabel('Demo Long Sector Name', '+1.00%', 60, 40)).toEqual({ size: 10, result: true });
  expect(tileLabel('AAAA', '+12.34%', 15, 12)).toBeNull();
});

test('currencies: the one Fidelity prices the security in; one with none is named so, never dollars', () => {
  const list = [pos('AAAA', { currentValue: 300, fields: { currency: 'USD' } }), pos('BBBB', { currentValue: 200, fields: { currency: ' cad' } }), pos('CCCC', { currentValue: 100 })];
  expect(tiles(list, 'currencies', 'today').map((x) => [x.key, x.value])).toEqual([['USD', 300], ['CAD', 200], [NO_CURRENCY, 100]]);
});

const cell = (usd: number | null, pct: number | null, base: number | null, clamped = false): TrCellLike => ({ usd, pct, base, from: '2025-12-14', clamped, why: usd === null ? 'noClose' : 'ok' });
const held = [
  pos('AAAA', { currentValue: 1100, sector: 'Technology', tr: { '1Y': cell(100, 10, 1000) } }),
  pos('BBBB', { currentValue: 450, sector: 'Technology', tr: { '1Y': cell(-50, -10, 500, true) } }),
  pos('CCCC', { currentValue: 900, sector: 'Technology', tr: { '1Y': cell(null, null, null) } }),
];

test('a period: the total return of a holding, the sum over the bases in a group; one with no number is grey and in no sum', () => {
  expect(tiles(held, 'holdings', '1y').map((x) => [x.key, x.gain, x.pct])).toEqual([['AAAA', 100, 10], ['CCCC', null, null], ['BBBB', -50, -10]]);
  const [tech] = tiles(held, 'sectors', '1y');
  expect(tech).toMatchObject({ value: 2450, gain: 50 });
  expect(tech!.pct).toBeCloseTo((50 / 1500) * 100, 9);
  expect(tiles(held, 'holdings', '5y').every((x) => x.gain === null && x.pct === null)).toBe(true); // no cell of that period
});

test('what a period does not cover: the holdings with no number and those bought inside it', () => {
  expect(periodGaps(held, '1y')).toEqual({ of: 3, missing: ['CCCC'], young: 1 });
  expect(periodGaps(ps, 'today')).toEqual({ of: 3, missing: ['BBBB', 'CCCC'], young: 0 });
  const all = held.map((p) => ({ ...p, tr: { All: cell(5, 1, 500, true) } }));
  expect(periodGaps(all, 'all')).toEqual({ of: 3, missing: [], young: 0 }); // All starts at the first buy for everyone
});

test('the periods in the owner\'s order, each but Today with its total return; an older saved one keeps its meaning', () => {
  expect(PILL_PERIODS.join(' ')).toBe('today 2d 3d 1w 2w 3w 1m 2m 3m 4m 6m 9m ytd 1y 2y 3y 5y all');
  expect(PILL_PERIODS.map(trPeriodOf)).toEqual([null, '2D', '3D', '1W', '2W', '3W', '1M', '2M', '1Q', '4M', '6M', '3Q', 'YTD', '1Y', '2Y', '3Y', '5Y', 'All']);
  expect([undefined, 'total', '7d', '1m', 'x'].map(asMapPeriod)).toEqual(['all', 'all', '1w', '1m', 'all']);
});

test('a logo only on the tile of a holding with text of 12 px or more', () => {
  expect(tileLogo({ size: 16 }, true)).toBe(true);
  expect(tileLogo({ size: 12 }, true)).toBe(true);
  expect(tileLogo({ size: 11 }, true)).toBe(false);
  expect(tileLogo({ size: 16 }, false)).toBe(false);
  expect(tileLogo(null, true)).toBe(false);
});
