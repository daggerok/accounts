/// <reference lib="esnext" />
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ZOOM_SETTLED, gutterBars, movedAxes, sameBars, scrollFor, scrollMoves, scrollOf, type Bar, type VirtualScroll } from '../app/gutter-bars';
import { gutterSides, showsBar, type GutterSide } from '../app/gutter-sides';
import { watchScrollFade } from '../app/scroll-fade';
import { shownMs } from '../app/scroll-shown';
import { useStore } from './useStore';

// The scrollbars of a table box, and of the page itself (ui/App.tsx), drawn in the page's gutters, outside the card
// (app/gutter-bars.ts says where): the box carries `scrollbar-hidden`, so its own bars take no room and cover no value.
// They show while the box scrolls and the seconds chosen in ⚙️ Settings after (app/scroll-shown.ts; only the bars of the
// way it moved: a scroll down shows no sideways bar), and while the pointer is over them; the thumb drags, a press on the
// track moves the thumb there. A control that floats in a gutter (data-over-bars) is drawn over the bars and takes its
// own press (index.css .gutter-bar). `frame`: the card around the box (default: the closest .card). `pin`: the box's down bar stays on one side (app/gutter-sides.ts showsBar). `virtual`: a box whose
// scroll down is not only its element's (app/gutter-bars.ts VirtualScroll); the object must keep its identity between draws
type Dir = 'v' | 'l' | 'h' | 't'; // the right and left gutters scroll down, the bottom and top ones sideways
const across = (d: Dir): boolean => d === 'h' || d === 't';
// the side chosen in ⚙️ Settings for each bar (app/gutter-sides.ts)
const SIDE: Record<Dir, GutterSide> = { v: 'right', l: 'left', h: 'bottom', t: 'top' };
const HIT = 12; // the width a pointer can catch, the thumb itself is thinner (index.css .gutter-bar)

export function GutterScrollbars({ box, frame, virtual, pin }: { box: React.RefObject<HTMLElement | null>; frame?: React.RefObject<HTMLElement | null>; virtual?: VirtualScroll; pin?: 'left' | 'right' }) {
  const [bars, setBars] = useState<{ v: Bar | null; l: Bar | null; h: Bar | null; t: Bar | null }>({ v: null, l: null, h: null, t: null });
  // which bars are shown: those that scroll down (right, left) and those that scroll sideways (bottom, top)
  const [shown, setShown] = useState({ down: false, across: false });
  const [host, setHost] = useState<HTMLElement | null>(null);
  const drag = useRef<{ dir: Dir; from: number; at: number } | null>(null);
  const sides = useStore(gutterSides);
  const live = useRef(bars);
  live.current = bars;

  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    // inside a ⤢ window the bars go into the window, above its dimmed page; inside a sliding panel (⚙️ Settings) into
    // its layer, above the page and its halo
    setHost(el.closest<HTMLElement>('[role="dialog"]') ?? el.closest<HTMLElement>('[data-overlay]') ?? document.body);
    let frameId = 0;
    const measure = (): void => {
      frameId = 0;
      const card = frame?.current ?? el.closest<HTMLElement>('.card') ?? el;
      const view = { width: document.documentElement.clientWidth, height: window.innerHeight };
      const next = gutterBars(el.getBoundingClientRect(), card.getBoundingClientRect(), view,
        scrollOf(el, virtual?.read()));
      // the same bars again (a scroll that moved nothing of ours): the same state object, no draw
      setBars((prev) => (sameBars(prev, next) ? prev : next));
    };
    const soon = (): void => { if (!frameId) frameId = requestAnimationFrame(measure); };
    const hide: { down?: ReturnType<typeof setTimeout>; across?: ReturnType<typeof setTimeout> } = {};
    let before = { top: scrollOf(el, virtual?.read()).top, left: el.scrollLeft };
    const show = (way: 'down' | 'across'): void => {
      setShown((s) => (s[way] ? s : { ...s, [way]: true }));
      if (hide[way] !== undefined) clearTimeout(hide[way]);
      hide[way] = setTimeout(() => setShown((s) => ({ ...s, [way]: false })), shownMs());
    };
    const onScroll = (): void => {
      soon();
      const now = { top: scrollOf(el, virtual?.read()).top, left: el.scrollLeft };
      const moved = movedAxes(before, now);
      before = now;
      if (moved.down) show('down');
      if (moved.across) show('across');
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    const unsubscribe = virtual?.subscribe(onScroll);
    // the box moves with the page and with panels that slide in above it
    // only the page and the scrollers around the box move it; every other scroller of the document is ignored
    const onOther = (e: Event): void => { if (scrollMoves(e.target, el)) soon(); };
    document.addEventListener('scroll', onOther, { capture: true, passive: true });
    document.addEventListener('transitionend', soon, true);
    document.addEventListener('animationend', soon, true);
    document.addEventListener(ZOOM_SETTLED, soon);
    window.addEventListener('resize', soon);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(soon);
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    ro?.observe(document.body);
    measure();
    return () => {
      if (frameId) cancelAnimationFrame(frameId);
      clearTimeout(hide.down);
      clearTimeout(hide.across);
      el.removeEventListener('scroll', onScroll);
      unsubscribe?.();
      document.removeEventListener('scroll', onOther, { capture: true });
      document.removeEventListener('transitionend', soon, true);
      document.removeEventListener('animationend', soon, true);
      document.removeEventListener(ZOOM_SETTLED, soon);
      window.removeEventListener('resize', soon);
      ro?.disconnect();
    };
  }, [box, frame, virtual]);

  // the marks of the soft edges (index.css .scroll-fade), for every box that has these bars
  useEffect(() => watchScrollFade(box.current), [box]);

  const scrollTo = (dir: Dir, at: number): void => {
    const el = box.current;
    const b = live.current[dir];
    if (!el || !b) return;
    if (across(dir)) { el.scrollLeft = scrollFor(b, at, el.scrollWidth, el.clientWidth); return; }
    const s = scrollOf(el, virtual?.read());
    const to = scrollFor(b, at, s.height, s.clientHeight);
    if (virtual) virtual.scrollTo(to);
    else el.scrollTop = to;
  };
  const down = (dir: Dir) => (e: React.PointerEvent<HTMLDivElement>): void => {
    const b = live.current[dir];
    if (!b || e.button !== 0) return;
    e.preventDefault();
    if (!across(dir)) virtual?.hold?.(true);
    const along = !across(dir) ? e.clientY : e.clientX;
    const onThumb = along >= b.start + b.at && along <= b.start + b.at + b.thumb;
    // a press on the track brings the thumb's middle there, then it drags from there
    const at = onThumb ? b.at : along - b.start - b.thumb / 2;
    if (!onThumb) scrollTo(dir, at);
    drag.current = { dir, from: along, at };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent<HTMLDivElement>): void => {
    const d = drag.current;
    if (!d) return;
    scrollTo(d.dir, d.at + (!across(d.dir) ? e.clientY : e.clientX) - d.from);
  };
  const up = (): void => { const d = drag.current; drag.current = null; if (d && !across(d.dir)) virtual?.hold?.(false); };

  const on = (d: Dir): Bar | null => (showsBar(sides, d, pin) ? bars[d] : null);
  if (!host || (!on('v') && !on('l') && !on('h') && !on('t'))) return null;
  const track = (dir: Dir, b: Bar) => {
    const v = !across(dir);
    const style: React.CSSProperties = v
      ? { left: b.cross - HIT / 2, top: b.start, width: HIT, height: b.len }
      : { top: b.cross - HIT / 2, left: b.start, height: HIT, width: b.len };
    const thumb: React.CSSProperties = v ? { top: b.at, height: b.thumb } : { left: b.at, width: b.thumb };
    return (
      <div key={dir} className="gutter-bar" data-dir={across(dir) ? 'h' : 'v'} data-side={dir} data-shown={(v ? shown.down : shown.across) || drag.current?.dir === dir ? 'on' : undefined} style={style} aria-hidden="true"
        onPointerDown={down(dir)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div className="gutter-thumb" style={thumb} />
      </div>
    );
  };
  return createPortal(<>{(['v', 'l', 'h', 't'] as const).map((d) => { const b = on(d); return b && track(d, b); })}</>, host);
}
