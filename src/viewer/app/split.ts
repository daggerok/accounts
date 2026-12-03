/// <reference lib="esnext" />
// The rules of panes side by side whose borders can be dragged (ui/SplitPanes.tsx; owner 2026-12-03: "I should be able
// to change chart middle size to make one wider and another thinner"): each pane's share of the room, summing to 1

/** the least share of a pane: a chart narrower than this shows nothing useful */
export const LEAST_SHARE = 0.15;

/** n equal shares */
export const evenSplit = (n: number): number[] => Array.from({ length: n }, () => 1 / n);

/** saved shares for n panes: n positive numbers, scaled to sum to 1; anything else is n equal shares */
export function asSplit(saved: unknown, n: number): number[] {
  if (!Array.isArray(saved) || saved.length !== n || !saved.every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0)) return evenSplit(n);
  const sum = (saved as number[]).reduce((a, b) => a + b, 0);
  return (saved as number[]).map((v) => v / sum);
}

/**
 * the border after pane i moved by `by` (a share of the room, + to the right or down): pane i grows, pane i + 1 shrinks
 * by the same, neither below `least`; the other panes keep their shares
 */
export function dragSplit(sizes: readonly number[], i: number, by: number, least = LEAST_SHARE): number[] {
  if (i < 0 || i + 1 >= sizes.length) return sizes.slice();
  const a = sizes[i];
  const b = sizes[i + 1];
  const d = Math.min(Math.max(by, Math.min(0, least - a)), Math.max(0, b - least));
  return sizes.map((v, k) => (k === i ? a + d : k === i + 1 ? b - d : v));
}

/** the saved shares of every set of panes, by its key (the intervals shown, `D,M`): only lists of numbers are kept */
export function asSplits(x: unknown): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  if (!x || typeof x !== 'object' || Array.isArray(x)) return out;
  Object.keys(x).forEach((k) => {
    const v = (x as Record<string, unknown>)[k];
    if (Array.isArray(v) && v.length > 1 && v.every((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)) out[k] = v.slice();
  });
  return out;
}

/** the least width of a TradingView chart: about 240 px and less, the widget cuts its price scale off (owner screenshots
 * 2026-12-03: 248 px charts were whole, 240 px ones cut) */
export const LEAST_CHART_WIDTH = 245;
/** the border between two panes (ui/SplitPanes.tsx, w-2) */
export const SPLIT_HANDLE = 8;

/** side by side while each of `n` panes gets at least `least` px of the box's width (less the borders), else one under another */
export const paneDir = (width: number, n: number, least = LEAST_CHART_WIDTH): 'across' | 'down' =>
  (n <= 1 || (width - (n - 1) * SPLIT_HANDLE) / n >= least ? 'across' : 'down');
