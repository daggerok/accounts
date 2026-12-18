/// <reference lib="esnext" />

/** what a key does to a chart window in ⤢ (null = not ours) */
export type ChartKey =
  | { kind: 'zoom'; factor: number }
  | { kind: 'pan'; share: number }
  | { kind: 'latest' }
  | { kind: 'reset' };

/** a zoom step: the window shows this many times the days (in) or its inverse (out) */
export const KEY_ZOOM = 1.25;
/** a pan step is this share of the days the window spans; Shift makes it the big one */
export const KEY_PAN = 0.2;
export const KEY_PAN_BIG = 0.8;

interface KeyLike { key: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }

/**
 * The chart hotkeys of the ⤢ window: + = and ArrowUp zoom in, - and ArrowDown zoom out, ArrowLeft goes to the past, ArrowRight
 * to the nearest day (Shift: a big step), End to the latest day, 0 and Home back to the chosen period. Ctrl, Cmd and Alt
 * keep the browser's own meaning (Ctrl + plus is the browser zoom), so they are never ours
 */
export function chartKey(e: KeyLike): ChartKey | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const step = e.shiftKey ? KEY_PAN_BIG : KEY_PAN;
  switch (e.key) {
    case '+': case '=': case 'ArrowUp': return { kind: 'zoom', factor: 1 / KEY_ZOOM };
    case '-': case '_': case 'ArrowDown': return { kind: 'zoom', factor: KEY_ZOOM };
    case 'ArrowLeft': return { kind: 'pan', share: -step };
    case 'ArrowRight': return { kind: 'pan', share: step };
    case 'End': return { kind: 'latest' };
    case '0': case 'Home': return { kind: 'reset' };
    default: return null;
  }
}

/** a field takes the keys for itself */
export function typing(target: EventTarget | null): boolean {
  const el = target as { tagName?: string; isContentEditable?: boolean } | null;
  const tag = el?.tagName?.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || !!el?.isContentEditable;
}
