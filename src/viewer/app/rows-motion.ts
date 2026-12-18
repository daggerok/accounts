/// <reference lib="esnext" />

/** one row of a big window moves to its new place, appears, or is gone: what the DOM side plays (rows-motion-dom.ts) */
export type RowMotion = { kind: 'move'; dy: number } | { kind: 'enter' } | { kind: 'leave' };

/** the same easing for every motion of the rows */
export const ROWS_EASING = 'cubic-bezier(.2,.8,.2,1)';
export const MOVE_MS = 260;
export const ENTER_MS = 200;
export const LEAVE_MS = 160;
/** a row that appears rises this far (px) while it fades in */
export const ENTER_RISE = 6;
/** a top that changed by this much or less is the same place (rounding of the layout) */
const SAME_PLACE = 1;

/**
 * What every row does between two draws of a big window, from the top of each keyed row (px from the top of the table
 * box's scroll content, before and after). A key in both whose top changed by more than 1px moves (dy is how far back
 * the row starts: old top minus new top); a key only in the new draw enters, but only when the old draw had rows (the
 * first rows of a window, or a table that was empty, just appear); a key only in the old draw leaves. Keys that stayed
 * put are not in the result, so a data refresh with the same rows in the same places plays nothing
 */
export function planRows(prev: ReadonlyMap<string, number>, next: ReadonlyMap<string, number>): Map<string, RowMotion> {
  const plan = new Map<string, RowMotion>();
  for (const [key, top] of next) {
    const was = prev.get(key);
    if (was === undefined) {
      if (prev.size > 0) plan.set(key, { kind: 'enter' });
    } else if (Math.abs(was - top) > SAME_PLACE) plan.set(key, { kind: 'move', dy: was - top });
  }
  for (const key of prev.keys()) if (!next.has(key)) plan.set(key, { kind: 'leave' });
  return plan;
}

/**
 * Inline style of one ghost cell: the width of the real cell, and the class limits of the real one (`max-w-0` of a
 * truncating Name cell, `w-full`) switched off, so the ghost cell measures exactly what the real cell measured
 */
export function ghostCellStyle(width: number): { width: string; minWidth: string; maxWidth: string } {
  const w = `${Math.max(0, Math.round(width))}px`;
  return { width: w, minWidth: w, maxWidth: 'none' };
}

/** inline style of the ghost table: placed like the real one, columns fixed by the first row */
export function ghostTableStyle(top: number, left: number, width: number): Record<string, string> {
  return { position: 'absolute', top: `${top}px`, left: `${left}px`, width: `${width}px`, minWidth: `${width}px`, maxWidth: 'none', tableLayout: 'fixed', pointerEvents: 'none' };
}
