/// <reference lib="esnext" />
import { useEffect, useRef, type RefObject } from 'react';
import { activePart, chainOf, easeOut, HOLD_MS, TAB_SCROLL_MS } from '../app/page-chain';
import type { Page } from '../app/pages';
import { goChained } from './useRoute';

/** the parts of the one page drawn (ui/PageSwitch.tsx marks each with data-chain) */
const part = (id: Page): HTMLElement | null => document.querySelector<HTMLElement>(`[data-chain="${id}"]`);

/** the element that scrolls: the box of the cards, on a phone the box of the whole page (App.tsx data-page, one screen tall), never the window */
export const scrollerOf = (box: HTMLElement | null, flow: boolean): HTMLElement | null => (flow ? box?.closest<HTMLElement>('[data-page]') ?? null : box);

/**
 * Summary and Categories are one page (app/page-chain.ts) and the tabs are anchors into it: while the page scrolls, the
 * lit tab and the address follow the part on screen (scroll-spy, written over the step in place so Back keeps walking
 * real clicks); a tab picked, or an address walked to, scrolls the page to that part, very fast (TAB_SCROLL_MS). Nothing is swapped or
 * remounted. Not while a panel, the Guide or a map is over the page
 */
export function useChainScroll(box: RefObject<HTMLElement | null>, tabs: RefObject<HTMLElement | null>, flow: boolean, page: Page | null, visible: readonly Page[], blocked: boolean): void {
  const live = useRef({ page, visible, blocked, flow });
  live.current = { page, visible, blocked, flow };
  // the part the spy lit last (or the one scrolled to), and the time until which a scroll made by a click is not read back
  const lit = useRef<Page | null>(null);
  const quietUntil = useRef(0);
  const timer = useRef(0);
  const anim = useRef(0);
  const unhold = useRef<() => void>(() => {});
  const holding = useRef(false);
  const frame = () => {
    const el = scrollerOf(box.current, live.current.flow);
    if (!el) return null;
    // what stays over the top of the page: the sticky tabs, on a phone (the tabs go up with the page) the line of the pages
    const over = live.current.flow ? el.querySelector('[data-line-over] > *') : tabs.current;
    // and one gutter under it, the one the first card has under the tabs panel
    const main = box.current?.querySelector('main');
    return { el, line: el.getBoundingClientRect().top + (over?.getBoundingClientRect().height ?? 0) + (main ? parseFloat(getComputedStyle(main).paddingTop) || 0 : 0) };
  };
  useEffect(() => {
    const read = () => {
      const { page: p, visible: v, blocked: b } = live.current;
      const ids = chainOf(v);
      // a held jump reads nothing: the layout that moves it scrolls before it is put right
      if (!p || b || holding.current || ids.indexOf(p) < 0) return;
      const wait = quietUntil.current - Date.now();
      if (wait > 0) { clearTimeout(timer.current); timer.current = window.setTimeout(read, wait + 30); return; }
      const s = frame();
      const els = ids.map(part);
      if (!s || els.some((e) => !e)) return;
      const at = activePart(els.map((e) => e!.getBoundingClientRect().top - s.line), s.el.scrollTop + s.el.clientHeight >= s.el.scrollHeight - 2, s.el.scrollTop > 1, s.el.getBoundingClientRect().bottom - s.line);
      const to = ids[at];
      if (to && to !== p) { lit.current = to; goChained(to); }
    };
    const target: EventTarget = scrollerOf(box.current, flow) ?? window;
    target.addEventListener('scroll', read, { passive: true });
    return () => { target.removeEventListener('scroll', read); clearTimeout(timer.current); cancelAnimationFrame(anim.current); };
  }, [box, flow]);
  // the parts above may still be coming (an address opened on a fresh load): the part jumped to is kept under the line
  // while the one page changes its height, until the reader touches the page or HOLD_MS passed. Without this the jump
  // ended on an earlier part and the spy wrote that part's address over the one asked for
  const hold = (page: Page, el: HTMLElement, after: number) => {
    unhold.current();
    const whole = el.querySelector('[data-chain-page]');
    if (!whole || typeof ResizeObserver === 'undefined') return;
    const start = performance.now() + after;
    const align = () => {
      const target = part(page);
      const s = frame();
      if (!target || !s || performance.now() < start) return;
      const off = chainOf(live.current.visible)[0] === page ? -s.el.scrollTop : target.getBoundingClientRect().top - s.line;
      if (Math.abs(off) < 1) return;
      quietUntil.current = Date.now() + 80;
      s.el.scrollTop += off;
    };
    const sizes = new ResizeObserver(align);
    const INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    const stop = () => { holding.current = false; sizes.disconnect(); clearTimeout(end); clearTimeout(landed); INPUT.forEach((e) => window.removeEventListener(e, stop, true)); };
    const end = window.setTimeout(stop, HOLD_MS);
    const landed = window.setTimeout(align, after + 30);
    INPUT.forEach((e) => window.addEventListener(e, stop, { capture: true, passive: true }));
    sizes.observe(whole);
    unhold.current = stop;
    holding.current = true;
  };
  useEffect(() => () => unhold.current(), []);
  // a page that is not the one the spy lit was asked for (a tab, Back, an address): scroll to its part
  useEffect(() => {
    if (!page || blocked || lit.current === page) return;
    lit.current = page;
    const ids = chainOf(visible);
    const el = part(page);
    const s = frame();
    if (ids.indexOf(page) < 0 || !el || !s) return;
    const delta = ids[0] === page ? -s.el.scrollTop : el.getBoundingClientRect().top - s.line;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    quietUntil.current = Date.now() + (smooth ? TAB_SCROLL_MS : 0) + 80;
    const from = s.el.scrollTop;
    const set = (top: number) => { s.el.scrollTop = top; };
    cancelAnimationFrame(anim.current);
    hold(page, s.el, smooth ? TAB_SCROLL_MS : 0);
    if (!smooth || delta === 0) { set(from + delta); return; }
    // our own quick ease-out, not the browser's slow smooth scroll
    const t0 = performance.now();
    const step = (now: number) => {
      const k = (now - t0) / TAB_SCROLL_MS;
      set(from + delta * easeOut(k));
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }, [page]);
}
