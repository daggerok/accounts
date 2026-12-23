import { useState } from 'react';
import { pct, usd } from '../app/format';
import { TONE_CLASS } from './taxTone';
import type { TaxTone } from '../app/qualified';
import { TickerLogo } from './TickerLogo';

// A donut with its legend (owner 2026-11-23: "sometime is very representative pie charts", Fidelity's asset allocation
// look). Colors follow the categorical palette in a fixed order (dataviz skill, validated on our light and dark card
// surfaces); past 7 slices the rest folds into "Other"; the legend names every slice with its share, so identity is
// never color alone (three light-mode hues sit under 3:1 contrast); 2px card-colored gaps between slices; hover tells
interface DonutSlice { name: string; symbol?: string; value: number; pct: number; note?: string; noteTone?: TaxTone }

const SLOTS = 7;

// The widths never come from the legend (owner 2026-12-21: "columns and donut charts are not jumping when we switch", "height can be different, but width of elements/columns must be the same"): the grid tracks are fixed by the card (side tracks 1fr from 0, the donut's track its own 140 px (DONUT_PX, written out in the class so Tailwind sees it), the stacked one a single 0-based track), so a longer or shorter legend moves the donut nowhere
export const DONUT_PX = 140;

/** a slice already named as the folded rest joins it, so no name is ever in the legend twice (it is the React key too) */
export function foldSlices(slices: DonutSlice[], otherName: string): DonutSlice[] {
  if (slices.length <= SLOTS + 1) return slices;
  const own = slices.filter((s) => s.name !== otherName);
  const head = own.slice(0, SLOTS);
  const rest = own.slice(SLOTS).concat(slices.filter((s) => s.name === otherName));
  return head.concat({ name: otherName, value: rest.reduce((s, x) => s + x.value, 0), pct: rest.reduce((s, x) => s + x.pct, 0) });
}

// in the ⤢ window the donut grows with it (owner 2026-12-08, answer a): as wide as its column and as tall as the screen
// leaves under the window's head (10rem with the gutters) and its legend (a row and its gap 1.5rem), never smaller than
// the card's 140 px
export const bigDonutWidth = (rows: number): string => `max(140px, min(100%, calc(100dvh - ${10 + rows * 1.5}rem)))`;

const color = (i: number, n: number, other: boolean) => (other && i === n - 1 ? 'var(--s-other)' : `var(--s${i + 1})`);

/** the colour of row i of n rows as the donut shows them: its own slot, and from the 8th row on, when the donut folds them, the Other grey (the Categories table's bars match the donut) */
export const rowColor = (i: number, n: number): string => (n > SLOTS + 1 && i >= SLOTS ? 'var(--s-other)' : `var(--s${i + 1})`);

/**
 * The colour of each name as the donut of these slices shows it: its own slot, and the Other grey for a name the donut
 * folded (the bars of the Categories tables match the donut, however the table is sorted)
 */
export function sliceColors(slices: DonutSlice[], otherName: string): (name: string) => string {
  const shown = slices.filter((s) => s.value > 0);
  const list = foldSlices(shown, otherName);
  const by = new Map(list.map((s, i) => [s.name, color(i, list.length, list.length < shown.length)]));
  return (name) => by.get(name) ?? 'var(--s-other)';
}

export function Donut({ slices, otherName, big }: { slices: DonutSlice[]; otherName: string; big?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const list = foldSlices(slices.filter((s) => s.value > 0), otherName);
  const folded = list.length < slices.filter((s) => s.value > 0).length;
  const total = list.reduce((s, x) => s + x.value, 0);
  if (!total) return null;
  const R = 60;
  const r = 38;
  const arc = (a0: number, a1: number) => {
    const p = (a: number, rad: number) => [70 + rad * Math.sin(a), 70 - rad * Math.cos(a)];
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const [x0, y0] = p(a0, R); const [x1, y1] = p(a1, R); const [x2, y2] = p(a1, r); const [x3, y3] = p(a0, r);
    return `M${x0},${y0}A${R},${R} 0 ${large} 1 ${x1},${y1}L${x2},${y2}A${r},${r} 0 ${large} 0 ${x3},${y3}Z`;
  };
  let a = 0;
  const shapes = list.map((s, i) => {
    const a0 = a;
    a += (s.value / total) * Math.PI * 2;
    const a1 = list.length === 1 ? a0 + Math.PI * 2 - 0.0001 : a;
    return { d: arc(a0, a1), i };
  });
  const h = hover === null ? null : list[hover]!;
  const noted = list.some((s) => !!s.note);
  return (
    // the donut stands in the middle and its legend, the one list of the slices, on its left (owner 2026-12-21: "our donut
    // must be located in a middle and legend of that donut located on the left side"); on a narrow card the donut comes
    // first and the legend under it (container query, the card's width, not the screen's)
    <div className={big ? 'flex flex-col items-center gap-4' : '@container grid grid-cols-[minmax(0,1fr)] items-center gap-4 @md:grid-cols-[minmax(0,1fr)_140px_minmax(0,1fr)]'} data-donut>
      <svg viewBox="0 0 140 140" width={big ? undefined : DONUT_PX} height={big ? undefined : DONUT_PX} className={big ? 'aspect-square h-auto flex-none' : 'flex-none justify-self-center @md:col-start-2 @md:row-start-1'}
        style={big ? { width: bigDonutWidth(list.length) } : undefined} onPointerLeave={() => setHover(null)}>
        {shapes.map(({ d, i }) => (
          <path key={i} d={d} fill={color(i, list.length, folded)} stroke="var(--card-bg)" strokeWidth="2"
            opacity={hover === null || hover === i ? 1 : 0.45} onPointerEnter={() => setHover(i)} style={{ transition: 'opacity .12s' }} />
        ))}
        {h && (
          <text x="70" y="74" textAnchor="middle" fontSize="13" fontWeight="600" fill="currentColor">{pct(h.pct)}</text>
        )}
      </svg>
      {/* slices with a note: the legend is a table, name, note and share each in a column of its own (subgrid rows) */}
      <ul className={`min-w-0 ${big ? 'max-w-full' : '@md:col-start-1 @md:row-start-1'} gap-y-1 text-sm ${noted ? 'grid grid-cols-[auto_auto_minmax(0,1fr)_auto] gap-x-2' : 'flex flex-col'}`}>
        {list.map((s, i) => (
          <li key={s.name} className={`${noted ? 'col-span-full grid grid-cols-subgrid' : 'flex gap-2'} items-center rounded px-1 ${hover === i ? 'bg-slate-100 dark:bg-slate-800' : ''}`}
            onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} title={`${s.name}: ${usd(s.value)} · ${pct(s.pct)}`}>
            <span className="size-2.5 flex-none rounded-full" style={{ background: color(i, list.length, folded) }} />
            <span className="flex min-w-0 flex-1 items-center"><span className="truncate">{s.name}</span>{s.symbol && <TickerLogo symbol={s.symbol} />}</span>
            {noted && <span className={`truncate ${s.noteTone ? TONE_CLASS[s.noteTone] : 'text-muted'}`}>{s.note ?? ''}</span>}
            <span className="num text-right text-muted">{pct(s.pct)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
