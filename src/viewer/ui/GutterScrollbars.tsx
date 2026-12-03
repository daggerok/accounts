/// <reference lib="esnext" />
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { gutterBars, scrollFor, type Bar } from '../app/gutter-bars';
import { gutterSides, type GutterSide } from '../app/gutter-sides';
import { SCROLL_SHOWN_MS } from './scrollbars';
import { useStore } from './useStore';

// The scrollbars of a table box drawn in the page's gutters, outside the card (app/gutter-bars.ts says where): the box
// carries `scrollbar-hidden`, so its own bars take no room and cover no value. Like the bars of the rest of the page they
// show while the box scrolls and 3 s after, and while the pointer is over them; the thumb drags, a press on the track
// moves the thumb there. `frame`: the card around the box (default: the closest .card)
type Dir = 'v' | 'l' | 'h' | 't'; // the right and left gutters scroll down, the bottom and top ones sideways
const across = (d: Dir): boolean => d === 'h' || d === 't';
// the side chosen in ⚙️ Settings for each bar (app/gutter-sides.ts)
const SIDE: Record<Dir, GutterSide> = { v: 'right', l: 'left', h: 'bottom', t: 'top' };
const HIT = 12; // the width a pointer can catch, the thumb itself is thinner (index.css .gutter-bar)

export function GutterScrollbars({ box, frame }: { box: React.RefObject<HTMLElement | null>; frame?: React.RefObject<HTMLElement | null> }) {
  const [bars, setBars] = useState<{ v: Bar | null; l: Bar | null; h: Bar | null; t: Bar | null }>({ v: null, l: null, h: null, t: null });
  const [shown, setShown] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const drag = useRef<{ dir: Dir; from: number; at: number } | null>(null);
  const sides = useStore(gutterSides);
  const live = useRef(bars);
  live.current = bars;

  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    // inside a ⤢ window the bars go into the window, above its dimmed page
    setHost(el.closest<HTMLElement>('[role="dialog"]') ?? document.body);
    let frameId = 0;
    const measure = (): void => {
      frameId = 0;
      const card = frame?.current ?? el.closest<HTMLElement>('.card') ?? el;
      const view = { width: document.documentElement.clientWidth, height: window.innerHeight };
      setBars(gutterBars(el.getBoundingClientRect(), card.getBoundingClientRect(), view,
        { top: el.scrollTop, left: el.scrollLeft, height: el.scrollHeight, width: el.scrollWidth, clientHeight: el.clientHeight, clientWidth: el.clientWidth }));
    };
    const soon = (): void => { if (!frameId) frameId = requestAnimationFrame(measure); };
    let hide: ReturnType<typeof setTimeout> | undefined;
    const onScroll = (): void => {
      soon();
      setShown(true);
      if (hide !== undefined) clearTimeout(hide);
      hide = setTimeout(() => setShown(false), SCROLL_SHOWN_MS);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    // the box moves with the page and with panels that slide in above it
    document.addEventListener('scroll', soon, { capture: true, passive: true });
    document.addEventListener('transitionend', soon, true);
    document.addEventListener('animationend', soon, true);
    window.addEventListener('resize', soon);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(soon);
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    ro?.observe(document.body);
    measure();
    return () => {
      if (frameId) cancelAnimationFrame(frameId);
      if (hide !== undefined) clearTimeout(hide);
      el.removeEventListener('scroll', onScroll);
      document.removeEventListener('scroll', soon, { capture: true });
      document.removeEventListener('transitionend', soon, true);
      document.removeEventListener('animationend', soon, true);
      window.removeEventListener('resize', soon);
      ro?.disconnect();
    };
  }, [box, frame]);

  const scrollTo = (dir: Dir, at: number): void => {
    const el = box.current;
    const b = live.current[dir];
    if (!el || !b) return;
    if (!across(dir)) el.scrollTop = scrollFor(b, at, el.scrollHeight, el.clientHeight);
    else el.scrollLeft = scrollFor(b, at, el.scrollWidth, el.clientWidth);
  };
  const down = (dir: Dir) => (e: React.PointerEvent<HTMLDivElement>): void => {
    const b = live.current[dir];
    if (!b || e.button !== 0) return;
    e.preventDefault();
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
  const up = (): void => { drag.current = null; };

  const on = (d: Dir): Bar | null => (sides.indexOf(SIDE[d]) >= 0 ? bars[d] : null);
  if (!host || (!on('v') && !on('l') && !on('h') && !on('t'))) return null;
  const track = (dir: Dir, b: Bar) => {
    const v = !across(dir);
    const style: React.CSSProperties = v
      ? { left: b.cross - HIT / 2, top: b.start, width: HIT, height: b.len }
      : { top: b.cross - HIT / 2, left: b.start, height: HIT, width: b.len };
    const thumb: React.CSSProperties = v ? { top: b.at, height: b.thumb } : { left: b.at, width: b.thumb };
    return (
      <div key={dir} className="gutter-bar" data-dir={across(dir) ? 'h' : 'v'} data-side={dir} data-shown={shown || drag.current ? 'on' : undefined} style={style} aria-hidden="true"
        onPointerDown={down(dir)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div className="gutter-thumb" style={thumb} />
      </div>
    );
  };
  return createPortal(<>{(['v', 'l', 'h', 't'] as const).map((d) => { const b = on(d); return b && track(d, b); })}</>, host);
}
