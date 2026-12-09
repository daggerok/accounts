/// <reference lib="esnext" />
import { useLayoutEffect, useRef } from 'react';
import { slideDx } from '../app/head-fit';
import { ZOOM_EASE, ZOOM_MS } from './Zoom';

/**
 * The controls of the Fundamentals window head stay in the centre while their width changes with the view (owner
 * 2026-12-09: "chart will slide to the right to be on center ... it must be animated ... panel should nicely slide to
 * the left"): the layout jumps to its new place at once and the view track slides there from where it was seen (FLIP,
 * transform only), the new controls fade in once the track is nearly home, a name that got wider is uncovered with it.
 * Places are read as offsetLeft (no transform in it, so the opening zoom does not disturb them), once per draw. A second
 * switch while sliding starts from the place seen at that moment. Reduced motion, no Web Animations: no slide.
 * `on`: the window is open; a closed (kept) window forgets its place, so opening it never slides
 */
export function useHeadSlide(view: string, on: boolean, track: React.RefObject<HTMLElement | null>, rest: React.RefObject<HTMLElement | null>): void {
  const was = useRef<{ view: string; left: number; name: number } | null>(null);
  const running = useRef<Animation[]>([]);
  useLayoutEffect(() => {
    const el = track.current;
    if (!on || !el) { was.current = null; return; }
    const sub = el.closest('[data-zoom-head]')?.querySelector<HTMLElement>('[data-zoom-sub]') ?? null;
    const prev = was.current;
    const now = { view, left: el.offsetLeft, name: sub ? sub.offsetWidth : 0 };
    was.current = now;
    if (!prev || prev.view === view) return;
    const drift = running.current.length && typeof DOMMatrixReadOnly !== 'undefined' ? new DOMMatrixReadOnly(getComputedStyle(el).transform).m41 : 0;
    running.current.forEach((a) => a.cancel());
    running.current = [];
    const dx = slideDx(prev.left, drift, now.left);
    const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!dx || reduced || typeof el.animate !== 'function') return;
    const list = [el.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: ZOOM_MS, easing: ZOOM_EASE })];
    const box = rest.current;
    if (box) list.push(box.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }], { duration: ZOOM_MS, easing: 'linear' }));
    const grown = now.name - prev.name;
    if (sub && grown > 0) list.push(sub.animate([{ clipPath: `inset(0 ${grown}px 0 0)` }, { clipPath: 'inset(0 0 0 0)' }], { duration: ZOOM_MS, easing: ZOOM_EASE }));
    running.current = list;
  });
}
