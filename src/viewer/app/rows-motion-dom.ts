/// <reference lib="esnext" />
import { ENTER_MS, ENTER_RISE, LEAVE_MS, MOVE_MS, ROWS_EASING, planRows } from './rows-motion';

/** where rows never move: anything marked data-no-motion */
const SKIP = '[data-no-motion]';
const ROW_ATTR = 'data-row-key';

interface Seen { top: number; clone: HTMLElement; widths: number[]; table: HTMLElement }

export interface RowsMotion {
  /** call after every draw of the box: plays what the rows did since the draw before */
  update(): void;
  /** the box goes away: no ghost stays in the DOM */
  stop(): void;
}

const reduced = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Rows of a big window glide to their new place, fade in and fade out when a sort, a filter or a switch (% and $, Funds
 * and Stocks, Upcoming and Past, a period) changes them (owner 2026-12-18). The page's own View Transition is off in a
 * window (animate.ts), so the window plays its own with the Web Animations API on its rows (no inline style stays). Rows
 * are the `[data-row-key]` elements of the box. A row that left is already gone from React's output, so each draw keeps
 * a clone of every row and the ones that left come back as a ghost (absolutely placed in the box, not a row, not
 * clickable) that fades out and removes itself. The first draw, the reduced-motion setting and anything inside
 * `[data-no-motion]` play nothing
 */
export function createRowsMotion(box: HTMLElement): RowsMotion {
  let seen: Map<string, Seen> | null = null;
  const ghosts = new Set<HTMLElement>();

  // transform-proof places: offsetTop ignores a row that is still moving
  const rowTop = (tr: HTMLElement, table: HTMLElement) => table.offsetTop + tr.offsetTop;

  const snapshot = (): Map<string, Seen> => {
    const out = new Map<string, Seen>();
    for (const el of box.querySelectorAll<HTMLElement>(`[${ROW_ATTR}]`)) {
      const key = el.getAttribute(ROW_ATTR);
      const table = el.closest('table');
      if (!key || !table || el.closest(SKIP) || out.has(key)) continue;
      const clone = el.cloneNode(true) as HTMLElement;
      clone.removeAttribute(ROW_ATTR);
      for (const inner of clone.querySelectorAll(`[${ROW_ATTR}]`)) inner.removeAttribute(ROW_ATTR);
      clone.removeAttribute('id');
      out.set(key, { top: rowTop(el, table), clone, widths: [...el.children].map((c) => (c as HTMLElement).offsetWidth), table });
    }
    return out;
  };

  const ghost = (s: Seen) => {
    const g = document.createElement('table');
    g.className = s.table.className;
    g.setAttribute('aria-hidden', 'true');
    g.setAttribute('data-row-ghost', '');
    Object.assign(g.style, { position: 'absolute', top: `${s.top}px`, left: `${s.table.offsetLeft}px`, width: `${s.table.offsetWidth}px`, tableLayout: 'fixed', pointerEvents: 'none' });
    [...s.clone.children].forEach((c, i) => { (c as HTMLElement).style.width = `${s.widths[i] ?? 0}px`; });
    const body = document.createElement('tbody');
    body.append(s.clone);
    g.append(body);
    box.append(g);
    ghosts.add(g);
    const done = () => { ghosts.delete(g); g.remove(); };
    const a = g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LEAVE_MS, easing: ROWS_EASING, fill: 'forwards' });
    a.onfinish = done;
    a.oncancel = done;
  };

  return {
    update() {
      if (typeof box.animate !== 'function' || reduced()) { seen = null; return; }
      const next = snapshot();
      const prev = seen;
      seen = next;
      if (!prev) return;
      const plan = planRows(new Map([...prev].map(([k, v]) => [k, v.top])), new Map([...next].map(([k, v]) => [k, v.top])));
      if (plan.size === 0) return;
      const rows = new Map<string, HTMLElement>();
      for (const el of box.querySelectorAll<HTMLElement>(`[${ROW_ATTR}]`)) {
        const key = el.getAttribute(ROW_ATTR);
        if (key && !rows.has(key)) rows.set(key, el);
      }
      for (const [key, motion] of plan) {
        if (motion.kind === 'leave') { const s = prev.get(key); if (s) ghost(s); continue; }
        const el = rows.get(key);
        if (!el) continue;
        if (motion.kind === 'move') {
          el.animate([{ transform: `translateY(${motion.dy}px)` }, { transform: 'translateY(0)' }], { duration: MOVE_MS, easing: ROWS_EASING });
        } else {
          el.animate([{ opacity: 0, transform: `translateY(${ENTER_RISE}px)` }, { opacity: 1, transform: 'translateY(0)' }], { duration: ENTER_MS, easing: ROWS_EASING });
        }
      }
    },
    stop() {
      for (const g of ghosts) g.remove();
      ghosts.clear();
      seen = null;
    },
  };
}
