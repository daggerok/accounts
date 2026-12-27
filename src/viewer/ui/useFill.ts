/// <reference lib="esnext" />
import { useEffect, useRef, useState } from 'react';

// A box that reaches down to the footer (owner 2026-11-24: "fix main area", a table stopped at 70% of the window): its
// height is the room between its top and the footer, measured again on a resize, when the page around it changes its
// size, and whenever `layout` changes (the phone's navbar folding takes 350 ms: measured while it moves). Also the
// box's own width, for layouts that follow it. One hook for every such box: the Positions table, the Activity table
// A panel that slides in or out above the box (⚙️ Settings, .slide-wrap, 0.35 s) moves it without resizing anything the
// observer watches, and a measure can land halfway (owner 2026-12-03: after ⚙️ closed the Positions card stayed 240 px
// high): the end of every transition on the page measures again
// The box ends where its card's bottom padding and border end above the footer, so the card ends AT the footer and the
// page has nothing to scroll while its content fits (owner 2026-12-21: "we must have not any scrolls", a short Closed
// table showed both page bars: the box reached the footer and the card's own bottom edge hung 22 px below it)
// `ready`: changes when the box appears later than its page (a table drawn once its data came), so it is found then
/** what lies under the box inside its card: the card's bottom padding and bottom border (0 for a box outside a card) */
export function cardBottom(card: Element | null): number {
  if (!card) return 0;
  const s = getComputedStyle(card);
  return (parseFloat(s.paddingBottom) || 0) + (parseFloat(s.borderBottomWidth) || 0);
}

export function useFill(box: React.RefObject<HTMLElement | null>, layout?: unknown, least = 240, ready?: unknown): { fill: number | null; width: number } {
  const [fill, setFill] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const remeasure = useRef<() => void>(() => undefined);
  useEffect(() => {
    const timers = [0, 120, 240, 380, 500].map((ms) => setTimeout(() => remeasure.current(), ms));
    return () => timers.forEach(clearTimeout);
  }, [layout]);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const measure = () => {
      const foot = document.querySelector('footer')?.getBoundingClientRect().top ?? window.innerHeight;
      setFill(Math.max(least, Math.floor(foot - el.getBoundingClientRect().top - cardBottom(el.closest('.card')))));
      setWidth(el.clientWidth);
    };
    measure();
    remeasure.current = measure;
    window.addEventListener('resize', measure);
    document.addEventListener('transitionend', measure, true);
    const ro = new ResizeObserver(measure);
    if (el.parentElement) ro.observe(el.parentElement);
    // the box the cards scroll in grows and shrinks with the navbar above it (a phone held sideways folds it on every page);
    // where the whole page scrolls (App.tsx data-page) that box is as tall as its cards and says nothing about the room
    const page = el.closest('[data-page]');
    const room = new ResizeObserver(() => { if (page?.getAttribute('data-page') === 'fixed') measure(); });
    const cards = el.closest('[data-scroll]');
    if (cards) room.observe(cards);
    return () => { window.removeEventListener('resize', measure); document.removeEventListener('transitionend', measure, true); ro.disconnect(); room.disconnect(); };
  }, [ready]);
  return { fill, width };
}

/**
 * The height of a card beside a column of cards (owner 2026-12-05, the 401k chart under Fidelity in Separate: "on
 * desktop if we see that we should already make our chart to bottom of that which high is not more than our window"):
 * as tall as the column, never taller than the window's room, never shorter than `least` (the card with its usual chart)
 */
export function fitHeight({ column, room, least }: { column: number; room: number; least: number }): number {
  return Math.max(least, Math.min(column, room));
}

/**
 * What `fitHeight` needs, measured: `column` = from the column's top to the bottom of its last card (the card's own
 * bottom margin left out), `room` = what the page gives a box that starts right under the tabs bar: the footer's top
 * minus the tabs bar's bottom and the gutter under it (the top padding of `main`), wherever the box is scrolled to.
 * Measured again on a resize, when the column changes its size (a card's view switched, its chips) and at the end of
 * every transition on the page, like `useFill`. Null while `on` is false
 */
export function useFitColumn(column: React.RefObject<HTMLElement | null>, on: boolean): { column: number; room: number } | null {
  const [fit, setFit] = useState<{ column: number; room: number } | null>(null);
  useEffect(() => {
    const el = column.current;
    if (!on || !el) { setFit(null); return undefined; }
    const measure = () => {
      const top = el.getBoundingClientRect().top;
      const bottom = Array.from(el.children).reduce((most, c) => Math.max(most, c.getBoundingClientRect().bottom), top);
      const foot = document.querySelector('footer')?.getBoundingClientRect().top ?? window.innerHeight;
      const tabs = document.querySelector('[data-tabs-wrap]')?.getBoundingClientRect().bottom ?? 0;
      const main = el.closest('main');
      const gutter = main ? parseFloat(getComputedStyle(main).paddingTop) || 0 : 0;
      const next = { column: Math.floor(bottom - top), room: Math.floor(foot - tabs - gutter) };
      setFit((cur) => (cur && cur.column === next.column && cur.room === next.room ? cur : next));
    };
    measure();
    window.addEventListener('resize', measure);
    document.addEventListener('transitionend', measure, true);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => { window.removeEventListener('resize', measure); document.removeEventListener('transitionend', measure, true); ro.disconnect(); };
  }, [on]);
  return fit;
}
