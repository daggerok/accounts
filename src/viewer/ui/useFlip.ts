/// <reference lib="esnext" />
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { zoomOpen } from '../app/overlay';
import { diffKeys, FLIP, lefts, nearViewport, staggerDelays } from './flip';

/**
 * Table transitions (owner 2026-12-15: "wow effect" when a filter or the Columns window changes the table). After the
 * table drew its new state this plays the change from the old one: rows and columns that stay glide to their new place
 * (FLIP), new ones rise in one by one, gone ones fade out as ghosts of what was there. Only transform, opacity and filter
 * (the glow on what is new is the opacity of a pseudo element, index.css .flip-new). Only rows and columns near the
 * viewport animate (the table draws only a window of its rows anyway); the rest, the first draw, a sort and prefers-reduced-motion
 * change at once. A change in the middle of a transition starts from where the cells are now.
 * `box`: the scroll box of the rows (a table whose rows are `tr[data-key]`), `head`: the box of the header table;
 * `order`: every row key in order (not only the drawn ones), `cols`: the keys of the shown columns after the first one
 */
interface Snap {
  order: readonly string[];
  cols: readonly string[];
  rows: Map<string, { top: number; clone: HTMLElement }>;
  colLeft: Map<string, { left: number; width: number }>;
  colgroup: Node | null;
  rowsClass: string;
  headClone: HTMLElement | null;
  drawn: string;
}

const reduced = (): boolean => typeof window === 'undefined' || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const sameList = (a: readonly string[], b: readonly string[]): boolean => a === b || (a.length === b.length && a.every((v, i) => v === b[i]));

/** how far a running transition has moved this element from its place */
function shift(el: Element | null | undefined, axis: 'x' | 'y'): number {
  if (!el || !el.getAnimations?.().some((a) => a.id === 'flip')) return 0;
  const m = new DOMMatrix(getComputedStyle(el).transform);
  return axis === 'x' ? m.m41 : m.m42;
}

function ghostLayer(host: HTMLElement): HTMLElement {
  let layer = host.querySelector<HTMLElement>(':scope > .flip-ghosts');
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'flip-ghosts';
    layer.setAttribute('aria-hidden', 'true');
    host.appendChild(layer);
  }
  return layer;
}

function plain(tr: HTMLElement): HTMLElement {
  const copy = tr.cloneNode(true) as HTMLElement;
  copy.removeAttribute('data-key');
  copy.removeAttribute('class');
  copy.querySelectorAll('[data-col],[data-key]').forEach((n) => { n.removeAttribute('data-col'); n.removeAttribute('data-key'); });
  return copy;
}

function take(box: HTMLElement, head: HTMLElement | null, order: readonly string[], cols: readonly string[]): Snap {
  const rowsTable = box.querySelector<HTMLElement>('table');
  const trs = Array.from(box.querySelectorAll<HTMLElement>('tr[data-key]'));
  const drawn = trs.map((r) => r.dataset.key).join('\n') + '|' + cols.join(',');
  const rows = new Map<string, { top: number; clone: HTMLElement }>();
  // a copy keeps no key and no class: the page and its tests look rows up by them, a ghost is not a row
  trs.forEach((tr) => rows.set(tr.dataset.key!, { top: tr.offsetTop, clone: plain(tr) }));
  const widths = Array.from(rowsTable?.querySelectorAll<HTMLElement>(':scope > colgroup > col') ?? []).map((c) => parseFloat(c.style.width) || 0);
  const at = lefts(widths);
  const colLeft = new Map<string, { left: number; width: number }>();
  cols.forEach((k, i) => colLeft.set(k, { left: at[i + 1] ?? 0, width: widths[i + 1] ?? 0 }));
  const headTable = head?.querySelector<HTMLElement>('table') ?? null;
  return { order, cols, rows, colLeft, colgroup: rowsTable?.querySelector('colgroup')?.cloneNode(true) ?? null, rowsClass: rowsTable?.className ?? '', headClone: headTable ? plain(headTable) : null, drawn };
}

export function useFlip(box: RefObject<HTMLElement | null>, head: RefObject<HTMLElement | null>, order: readonly string[], cols: readonly string[]): void {
  const snap = useRef<Snap | null>(null);
  const [, again] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || typeof el.animate !== 'function' || typeof el.getAnimations !== 'function') return;
    // a big window (Columns) covers the table: nothing is played and the old picture is kept; when the window closes the
    // table draws again and the change plays from that picture, in view
    if (snap.current && zoomOpen(document)) {
      const wait = setInterval(() => { if (!zoomOpen(document)) { clearInterval(wait); again((n) => n + 1); } }, 60);
      return () => clearInterval(wait);
    }
    const prev = snap.current;
    // no layout (a test DOM, a hidden tab panel): nothing to move, only keep the picture of the table
    const laidOut = el.clientHeight > 0;
    const trs = Array.from(el.querySelectorAll<HTMLElement>('tr[data-key]'));
    const drawn = trs.map((r) => r.dataset.key).join('\n') + '|' + cols.join(',');
    // nothing to play: the same rows and columns, only a scroll or a data refresh
    if (prev && prev.drawn === drawn && sameList(prev.order, order)) return;
    const rowDiff = prev && !sameList(prev.order, order) ? diffKeys(prev.order, order) : null;
    const colDiff = prev && !sameList(prev.cols, cols) ? diffKeys(prev.cols, cols) : null;
    const playRows = !!rowDiff && !rowDiff.sameSet;
    const playCols = !!colDiff && !colDiff.sameSet;
    if (!prev || !laidOut || reduced() || (!playRows && !playCols)) { snap.current = take(el, head.current, order, cols); return; }

    const headBox = head.current;
    const viewH = el.clientHeight;
    const margin = viewH * FLIP.nearViewport;
    const near = (top: number): boolean => nearViewport(top, 50, el.scrollTop, viewH, margin);
    const tableWidth = el.querySelector<HTMLElement>('table')?.offsetWidth ?? 0;
    const opts = (ms: number, delay = 0, fill: FillMode = 'backwards'): KeyframeAnimationOptions => ({ id: 'flip', duration: ms, delay, easing: FLIP.ease, fill });
    const blur = (px: number): string => (FLIP.blur ? `blur(${px}px)` : 'none');
    const enterFrames = (): Keyframe[] => [{ opacity: 0, transform: `translateY(${FLIP.rise}px)`, filter: blur(FLIP.blur) }, { opacity: 1, transform: 'none', filter: blur(0) }];
    const glow = (cells: Element[], delay: number): void => {
      cells.forEach((c) => c.classList.add('flip-new'));
      setTimeout(() => cells.forEach((c) => c.classList.remove('flip-new')), delay + FLIP.glowMs + 80);
      cells.forEach((c) => (c as HTMLElement).style.setProperty('--flip-delay', `${delay}ms`));
    };
    el.style.setProperty('--flip-glow-ms', `${FLIP.glowMs}ms`);

    // where the rows were on screen a moment ago: their place before this draw plus what a running transition still shows
    const before = new Map<string, number>();
    trs.forEach((tr) => { const s = prev.rows.get(tr.dataset.key!); if (s) before.set(tr.dataset.key!, s.top + shift(tr, 'y')); });
    const headCell = (key: string): HTMLElement | null => headBox?.querySelector<HTMLElement>(`th[data-col="${CSS.escape(key)}"]`) ?? null;
    const colBefore = new Map<string, number>();
    cols.forEach((k) => { const s = prev.colLeft.get(k); if (s) colBefore.set(k, s.left + shift(headCell(k), 'x')); });
    const stop = (a: Animation): void => { a.finished.catch(() => {}); a.cancel(); };
    el.getAnimations({ subtree: true }).filter((a) => a.id === 'flip').forEach(stop);
    headBox?.getAnimations({ subtree: true }).filter((a) => a.id === 'flip').forEach(stop);

    const layer = ghostLayer(el);
    const headLayer = headBox ? ghostLayer(headBox) : null;
    const { colgroup, rowsClass } = prev;

    if (playRows) {
      // new in the list, or in the list before but not drawn then (a row below the window comes up when others leave)
      const entered = new Set(rowDiff!.entered);
      trs.forEach((tr) => { if (!prev.rows.has(tr.dataset.key!)) entered.add(tr.dataset.key!); });
      const mine = trs.filter((tr) => entered.has(tr.dataset.key!) && near(tr.offsetTop));
      const delays = staggerDelays(mine.length, FLIP.enterMs);
      mine.forEach((tr, i) => {
        tr.animate(enterFrames(), opts(FLIP.enterMs, delays[i]));
        glow(Array.from(tr.children), delays[i]!);
      });
      trs.forEach((tr) => {
        const was = before.get(tr.dataset.key!);
        if (was === undefined || entered.has(tr.dataset.key!)) return;
        const d = was - tr.offsetTop;
        if (Math.abs(d) < 1 || !(near(tr.offsetTop) || near(was))) return;
        tr.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], opts(FLIP.glideMs));
      });
      const gone = rowDiff!.left.map((k) => prev.rows.get(k)).filter((s): s is { top: number; clone: HTMLElement } => !!s && near(s.top)).slice(0, FLIP.maxGhosts);
      const gd = staggerDelays(gone.length, FLIP.leaveMs);
      gone.forEach((s, i) => {
        const ghost = document.createElement('div');
        ghost.className = 'flip-ghost';
        ghost.style.cssText = `top:${s.top}px;width:${tableWidth}px`;
        const table = document.createElement('table');
        table.className = rowsClass;
        table.style.cssText = `table-layout:fixed;width:${tableWidth}px`;
        if (colgroup) table.appendChild(colgroup.cloneNode(true));
        const body = document.createElement('tbody');
        body.appendChild(s.clone.cloneNode(true));
        table.appendChild(body);
        ghost.appendChild(table);
        layer.appendChild(ghost);
        const a = ghost.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.97)' }], opts(FLIP.leaveMs, gd[i], 'both'));
        a.onfinish = () => ghost.remove();
        setTimeout(() => ghost.remove(), FLIP.capMs + 500);
      });
    }

    if (playCols) {
      const entered = colDiff!.entered;
      const bodyCells = (i: number): HTMLElement[] => trs.filter((tr) => near(tr.offsetTop)).map((tr) => tr.children[i + 1] as HTMLElement | undefined).filter((c): c is HTMLElement => !!c && c.tagName === 'TD' && tr0(c));
      const tr0 = (c: HTMLElement): boolean => c.parentElement?.children.length !== 1;
      const delays = staggerDelays(entered.length, FLIP.enterMs + FLIP.headLeadMs);
      entered.forEach((k, j) => {
        const i = cols.indexOf(k);
        const th = Array.from(headBox?.querySelectorAll<HTMLElement>(`tr > :nth-child(${i + 2})`) ?? []);
        th.forEach((c) => c.animate(enterFrames(), opts(FLIP.enterMs, delays[j])));
        const cells = bodyCells(i);
        const d = (delays[j] ?? 0) + FLIP.headLeadMs;
        cells.forEach((c) => c.animate(enterFrames(), opts(FLIP.enterMs, d)));
        glow(cells, d);
      });
      const widths = Array.from(el.querySelectorAll<HTMLElement>('table > colgroup > col')).map((c) => parseFloat(c.style.width) || 0);
      const now = lefts(widths);
      cols.forEach((k, i) => {
        const was = colBefore.get(k);
        if (was === undefined || entered.includes(k)) return;
        const d = was - (now[i + 1] ?? 0);
        if (Math.abs(d) < 1) return;
        const frames = [{ transform: `translateX(${d}px)` }, { transform: 'none' }];
        headBox?.querySelectorAll<HTMLElement>(`tr > :nth-child(${i + 2})`).forEach((c) => c.animate(frames, opts(FLIP.glideMs)));
        bodyCells(i).forEach((c) => c.animate(frames, opts(FLIP.glideMs)));
      });
      // a gone column is drawn again where it was, as a slice of the old rows, and fades out
      const slice = (host: HTMLElement, tableClass: string, cg: Node | null, rowsOf: HTMLElement[], top: number, key: string, delay: number): void => {
        const at = prev.colLeft.get(key);
        if (!at) return;
        const ghost = document.createElement('div');
        ghost.className = 'flip-ghost flip-slice';
        ghost.style.cssText = `top:${top}px;left:${at.left}px;width:${at.width}px`;
        const table = document.createElement('table');
        table.className = tableClass;
        table.style.cssText = `table-layout:fixed;width:${tableWidth}px;margin-left:-${at.left}px`;
        if (cg) table.appendChild(cg.cloneNode(true));
        const body = document.createElement('tbody');
        rowsOf.forEach((r) => body.appendChild(r.cloneNode(true)));
        table.appendChild(body);
        ghost.appendChild(table);
        host.appendChild(ghost);
        const a = ghost.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.97)' }], opts(FLIP.leaveMs, delay, 'both'));
        a.onfinish = () => ghost.remove();
        setTimeout(() => ghost.remove(), FLIP.capMs + 500);
      };
      const gone = colDiff!.left.slice(0, FLIP.maxGhosts);
      const gd = staggerDelays(gone.length, FLIP.leaveMs);
      const oldRows = Array.from(prev.rows.values()).filter((s) => near(s.top)).sort((a, b) => a.top - b.top);
      gone.forEach((k, j) => {
        if (oldRows.length) slice(layer, prev.rowsClass, prev.colgroup, oldRows.map((s) => s.clone), oldRows[0]!.top, k, gd[j] ?? 0);
        const hc = prev.headClone;
        const headRows = hc ? Array.from(hc.querySelectorAll<HTMLElement>('tr')) : [];
        if (headLayer && hc && headRows.length) slice(headLayer, hc.className, hc.querySelector('colgroup'), headRows, 0, k, gd[j] ?? 0);
      });
    }
    snap.current = take(el, head.current, order, cols);
  });
}
