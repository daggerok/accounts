/// <reference lib="esnext" />
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { chainTarget, edgesOf, touchStep, WHEEL0, wheelStep, type Direction, type Edges, type Wheel } from '../app/page-chain';
import type { Page } from '../app/pages';
import { goChained } from './useRoute';

/** the scroller of the page: its own box, or the whole window where the phone scrolls the page itself */
const scroller = (box: HTMLElement | null, flow: boolean): { edges: () => Edges; to: (top: number) => void } | null => {
  if (flow) {
    const el = document.scrollingElement;
    return el ? { edges: () => edgesOf(el.scrollTop, el.clientHeight, el.scrollHeight), to: (top) => window.scrollTo({ top }) } : null;
  }
  return box ? { edges: () => edgesOf(box.scrollTop, box.clientHeight, box.scrollHeight), to: (top) => { box.scrollTop = top; } } : null;
};

/**
 * Scrolling past the end of a page of the chain (app/page-chain.ts) goes on to the next page, and past the start back to
 * the one before, so Summary and Categories read as one long page (owner 2026-12-21). Wheel and touch; the tabs still pick
 * a page. The address follows without a step of history (useRoute goChained). The page arrived at shows from its top
 * going down and from its bottom going up
 */
export function useChainScroll(box: RefObject<HTMLElement | null>, flow: boolean, page: Page | null, visible: readonly Page[], blocked: boolean): void {
  const live = useRef({ page, visible, blocked, flow });
  live.current = { page, visible, blocked, flow };
  const arrive = useRef<Direction | null>(null);
  useEffect(() => {
    let wheel: Wheel = WHEEL0;
    let touch: { y: number; edges: Edges } | null = null;
    let busy = 0;
    const leave = (dir: Direction, edges: Edges): boolean => {
      const { page: p, visible: v, blocked: b } = live.current;
      if (!p || b || Date.now() < busy) return false;
      const to = chainTarget(p, dir, edges, v);
      if (!to) return false;
      busy = Date.now() + 700;
      arrive.current = dir;
      goChained(to);
      return true;
    };
    const sc = () => scroller(box.current, live.current.flow);
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.deltaY === 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      // a wheel over something that scrolls on its own (a table, a list) is its own business
      if (e.target instanceof Element && inner(e.target, e.deltaY)) { wheel = { ...WHEEL0, at: Date.now() }; return; }
      const s = sc();
      if (!s) return;
      const r = wheelStep(wheel, Date.now(), e.deltaY, s.edges());
      wheel = r.wheel;
      if (r.go && leave(r.go, s.edges())) wheel = WHEEL0;
    };
    const onStart = (e: TouchEvent) => { const s = sc(); touch = s && e.touches.length === 1 ? { y: e.touches[0].clientY, edges: s.edges() } : null; };
    const onMove = (e: TouchEvent) => {
      if (!touch || e.touches.length !== 1) return;
      const dir = touchStep(touch.y, e.touches[0].clientY, touch.edges);
      if (dir && leave(dir, touch.edges)) touch = null;
    };
    const onEnd = () => { touch = null; };
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
    };
  }, [box]);
  // the page drawn: from its top going down, from its bottom going up
  useLayoutEffect(() => {
    const dir = arrive.current;
    if (!dir) return;
    arrive.current = null;
    const s = scroller(box.current, flow);
    if (!s) return;
    const el = flow ? document.scrollingElement : box.current;
    s.to(dir === 'down' ? 0 : el ? el.scrollHeight : 0);
  }, [page, box, flow]);
}

/** an element under the wheel, inside the page, that can still scroll the way the wheel goes (a table with its own scroll) */
function inner(el: Element, dy: number): boolean {
  for (let n: Element | null = el; n && !n.hasAttribute('data-scroll') && n !== document.body; n = n.parentElement) {
    const o = getComputedStyle(n).overflowY;
    if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight + 1) {
      if (dy > 0 ? n.scrollTop + n.clientHeight < n.scrollHeight - 1 : n.scrollTop > 0) return true;
    }
  }
  return false;
}
