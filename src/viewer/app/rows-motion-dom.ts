/// <reference lib="esnext" />
import { ENTER_MS, ENTER_RISE, LEAVE_MS, MOVE_MS, ROWS_EASING, ghostCellStyle, ghostTableStyle, planRows } from './rows-motion';

/** where rows never move: anything marked data-no-motion */
const SKIP = '[data-no-motion]';
const ROW_ATTR = 'data-row-key';

/** `el` is kept as it was drawn: React detaches it with its content when the row leaves, and only then it is cloned */
interface Seen { top: number; height: number; el: HTMLElement; widths: number[]; table: HTMLElement }

export interface RowsMotion {
  /** call after every draw of the box: plays what the rows did since the draw before */
  update(): void;
  /** the box goes away: no ghost stays in the DOM */
  stop(): void;
}

/** the cells that give the widths: a tr's own, or the first row of a keyed tbody */
const cellsOf = (el: HTMLElement): HTMLCollection => (el instanceof HTMLTableSectionElement ? el.rows[0]?.children ?? el.children : el.children);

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

  // only rows whose old or new place is inside the visible part of the box animate (a sort of 500 rows starts a few)
  const visible = (top: number, height: number) => top + height >= box.scrollTop - 40 && top <= box.scrollTop + box.clientHeight + 40;

  const snapshot = (): Map<string, Seen> => {
    const out = new Map<string, Seen>();
    box.querySelectorAll<HTMLElement>(`[${ROW_ATTR}]`).forEach((el) => {
      const key = el.getAttribute(ROW_ATTR);
      const table = el.closest('table');
      if (!key || !table || el.closest(SKIP) || out.has(key)) return;
      out.set(key, { top: rowTop(el, table), height: el.offsetHeight, el, widths: Array.from(cellsOf(el), (c) => (c as HTMLElement).offsetWidth), table });
    });
    return out;
  };

  const ghost = (s: Seen) => {
    const g = document.createElement('table');
    g.className = s.table.className;
    g.setAttribute('aria-hidden', 'true');
    g.setAttribute('data-row-ghost', '');
    Object.assign(g.style, ghostTableStyle(s.top, s.table.offsetLeft, s.table.offsetWidth));
    g.inert = true;
    const clone = s.el.cloneNode(true) as HTMLElement;
    clone.removeAttribute(ROW_ATTR);
    clone.querySelectorAll(`[${ROW_ATTR}]`).forEach((inner) => inner.removeAttribute(ROW_ATTR));
    clone.removeAttribute('id');
    Array.from(cellsOf(clone)).forEach((c, i) => Object.assign((c as HTMLElement).style, ghostCellStyle(s.widths[i] ?? 0)));
    if (clone instanceof HTMLTableSectionElement) g.append(clone);
    else {
      const body = document.createElement('tbody');
      body.append(clone);
      g.append(body);
    }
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
      const plan = planRows(new Map(Array.from(prev, ([k, v]) => [k, v.top])), new Map(Array.from(next, ([k, v]) => [k, v.top])));
      if (plan.size === 0) return;
      const rows = new Map<string, HTMLElement>();
      box.querySelectorAll<HTMLElement>(`[${ROW_ATTR}]`).forEach((el) => {
        const key = el.getAttribute(ROW_ATTR);
        if (key && !rows.has(key)) rows.set(key, el);
      });
      plan.forEach((motion, key) => {
        if (motion.kind === 'leave') { const s = prev.get(key); if (s && visible(s.top, s.height)) ghost(s); return; }
        const was = prev.get(key);
        const now = next.get(key);
        if (!now || !(visible(now.top, now.height) || (was && visible(was.top, was.height)))) return;
        const el = rows.get(key);
        if (!el) return;
        if (motion.kind === 'move') {
          el.animate([{ transform: `translateY(${motion.dy}px)` }, { transform: 'translateY(0)' }], { duration: MOVE_MS, easing: ROWS_EASING });
        } else {
          el.animate([{ opacity: 0, transform: `translateY(${ENTER_RISE}px)` }, { opacity: 1, transform: 'translateY(0)' }], { duration: ENTER_MS, easing: ROWS_EASING });
        }
      });
    },
    stop() {
      ghosts.forEach((g) => g.remove());
      ghosts.clear();
      seen = null;
    },
  };
}
