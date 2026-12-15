// The pure parts of the table transitions (useFlip.ts): which keys came or went, the stagger of the one-by-one enter
// and leave, which rows are near the viewport. All timing lives in the one FLIP object, tune it here
export const FLIP = {
  ease: 'cubic-bezier(0.22, 1, 0.36, 1)', // soft, no overshoot
  glideMs: 240, // what stays glides to its new place
  enterMs: 260, // a bit slower than leaving
  leaveMs: 200,
  stepMs: 20, // one row or column after the other
  capMs: 700, // the whole thing, first start to last end
  headLeadMs: 70, // a new column's head slides in this much before the cells below
  rise: 7, // px a new row or cell rises
  blur: 3, // px, sharp at the end; 0 turns the blur off
  glowMs: 600, // the accent glow on what is new
  nearViewport: 0.5, // rows within half a screen of the viewport animate, the rest change at once
  maxGhosts: 40, // leaving rows or columns drawn at most
};
export type FlipConfig = typeof FLIP;

export interface KeyDiff { entered: string[]; left: string[]; sameSet: boolean }

/** the keys that are new in `next`, the keys gone from `prev` (both in list order), and whether only the order may differ */
export function diffKeys(prev: readonly string[], next: readonly string[]): KeyDiff {
  const had = new Set(prev);
  const has = new Set(next);
  const entered = next.filter((k) => !had.has(k));
  const left = prev.filter((k) => !has.has(k));
  return { entered, left, sameSet: !entered.length && !left.length };
}

/** start delay (ms) of each of `count` items entering or leaving one by one: `step` apart, squeezed so the last one still ends within `cap` */
export function staggerDelays(count: number, durationMs: number, cfg: Pick<FlipConfig, 'stepMs' | 'capMs'> = FLIP): number[] {
  if (count <= 0) return [];
  const room = Math.max(0, cfg.capMs - durationMs);
  const step = count > 1 ? Math.min(cfg.stepMs, room / (count - 1)) : 0;
  return Array.from({ length: count }, (_v, i) => Math.round(i * step * 100) / 100);
}

/** is a row at `top` (content coordinates) of `height` inside the scroll box window of `viewH` plus `margin` px on each side */
export function nearViewport(top: number, height: number, scrollTop: number, viewH: number, margin: number): boolean {
  return top + height >= scrollTop - margin && top <= scrollTop + viewH + margin;
}

/** the left edge of every column from its widths: [100, 50, 70] -> [0, 100, 150] */
export function lefts(widths: readonly number[]): number[] {
  const out: number[] = [];
  let at = 0;
  widths.forEach((w) => { out.push(at); at += w; });
  return out;
}
