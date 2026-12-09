/// <reference lib="esnext" />
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { onEnd, onGo, onScroll, scrollRest, SETTLE, topOf, WRAP_MS, wrapFrames, wraps, type ScrollMove, type ScrollState } from '../app/fund-scroll';
import type { PageScroll } from '../app/embed-scroll';
import { joinedScroll, splitScroll } from '../app/fund-bars';
import type { VirtualScroll } from '../app/gutter-bars';
import type { FundView } from '../app/tv-chart';
import { GutterScrollbars } from './GutterScrollbars';
import { ZOOM_MS } from './Zoom';

// The Fundamentals window as one scroll (app/fund-scroll.ts, owner 2026-12-08: "smoother scroll down without jumping from
// trading vire charts into fundamentals"): the charts with a rail under them on top, the Stocks ticker page under them, both
// in one real scroll box with no scrollbar. The browser moves the box under the wheel, the trackpad and the finger; when the
// reader's scroll ends, the box settles on a view (on, or back for a short move) with a smooth scroll. Both views stay drawn,
// the one not settled on is inert, so the charts keep their zoom and the page its scroll. Back from the end of the page the
// chart slides in from below; with reduced motion asked by the system every move of ours is instant.
// The window's scroll and the page's own (it says it, ui/useEmbedScroll.ts) are drawn as one bar in the window's margins
// (app/fund-bars.ts, ui/GutterScrollbars.tsx virtual), on the sides and for the seconds of ⚙️ Settings; while a bar is held the window does not settle
const EASE = 'cubic-bezier(.2,.8,.2,1)';
// the rail: a click or Enter on it goes down to the page, a wheel or a finger on it scrolls the window; hovering or focusing
// it starts loading the page, so it is there when the scroll begins; 44 px tall on a touch screen
const RAIL = 'hit flex h-7 w-full flex-none select-none items-center justify-center rounded-lg text-xs font-medium text-slate-500 outline-none transition-colors hover:bg-slate-100 hover:text-slate-900 keys-focus:text-brand dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 [@media(pointer:coarse)]:h-11';

const span = (el: HTMLElement): number => el.scrollHeight - el.clientHeight;
const reduced = (): boolean => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function FundScroll({ view, move, open, chart, page, boxRef, onView, onNear, onRail, hasPage = true, railLabel, railTitle, pageScroll, onPageScroll }: {
  view: FundView;
  move: ScrollMove;
  open: boolean;
  chart: React.ReactNode;
  page: React.ReactNode;
  boxRef: React.Ref<HTMLDivElement>;
  onView: (view: FundView) => void;
  onNear: (view: FundView) => void;
  onRail: () => void;
  /** false: the charts alone, no rail and no page under them */
  hasPage?: boolean;
  railLabel: string;
  railTitle: string;
  /** the Stocks page's own scroll (ui/useEmbedScroll.ts), null inside until the page says it: then no bars */
  pageScroll?: { get(): PageScroll | null; subscribe(fn: () => void): () => void };
  /** a drag of the bar past the charts: the page scrolls to this top */
  onPageScroll?: (top: number) => void;
}): React.ReactElement {
  const root = useRef<HTMLDivElement | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const chartEl = useRef<HTMLElement>(null);
  const pageEl = useRef<HTMLElement>(null);
  const state = useRef<ScrollState>(scrollRest(view, 0));
  const viewRef = useRef(view);
  viewRef.current = view;
  const onViewRef = useRef(onView);
  onViewRef.current = onView;
  const onNearRef = useRef(onNear);
  onNearRef.current = onNear;
  const pageRef = useRef(pageScroll);
  pageRef.current = pageScroll;
  const onPageScrollRef = useRef(onPageScroll);
  onPageScrollRef.current = onPageScroll;
  // the bars: a held bar keeps the window from settling, on release the scroll's end rule runs
  const held = useRef(false);
  const endRef = useRef<() => void>(() => undefined);
  const barSubs = useRef(new Set<() => void>());
  const tellBars = (): void => barSubs.current.forEach((fn) => fn());
  const virtual = useMemo<VirtualScroll>(() => ({
    read: () => {
      const el = scroller.current;
      if (!el) return { top: 0, height: 0, clientHeight: 0 };
      return joinedScroll({ top: el.scrollTop, span: span(el), clientHeight: el.clientHeight }, pageRef.current?.get() ?? null);
    },
    scrollTo: (top) => {
      const el = scroller.current;
      if (!el) return;
      const r = splitScroll(top, span(el), pageRef.current?.get() ?? null);
      el.scrollTop = r.fund;
      if (r.page !== null) onPageScrollRef.current?.(r.page);
    },
    subscribe: (fn) => { barSubs.current.add(fn); return () => { barSubs.current.delete(fn); }; },
    hold: (on) => { held.current = on; if (!on) endRef.current(); },
  }), []);
  // the page's scroll changed inside its frame: the bars follow
  useEffect(() => pageScroll?.subscribe(tellBars), [pageScroll]);
  // the window grows out of its button (ui/Zoom.tsx, a Web Animation: no animationend event): the bars are measured again
  // once it stands; a closed window holds no bar
  useEffect(() => {
    if (!open) { held.current = false; return undefined; }
    const id = setTimeout(tellBars, ZOOM_MS + 40);
    return () => clearTimeout(id);
  }, [open]);
  // a window kept closed (ui/Zoom.tsx keep: hidden and inert) moves at once: opened again, it shows its view at once
  const parked = (): boolean => !!root.current?.closest('[inert]');
  const glide = (el: HTMLElement, to: FundView): void => el.scrollTo({ top: topOf(to, span(el)), behavior: reduced() || parked() ? 'auto' : 'smooth' });
  // opened (also the first draw): the box rests on the view at once, a kept window too
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!open || !el) return;
    el.scrollTop = topOf(view, span(el));
    state.current = scrollRest(view, span(el));
  }, [open]);
  // a view asked for by the pill, the rail or the Stocks page
  useLayoutEffect(() => {
    const el = scroller.current;
    const c = chartEl.current;
    const pg = pageEl.current;
    if (move.n === 0 || !el || !c || !pg) return undefined;
    const top = el.scrollTop;
    const sp = span(el);
    if (wraps(move.why, move.to, top, sp)) {
      const land = (): void => { el.style.overflowY = ''; el.scrollTop = 0; state.current = scrollRest('chart', span(el)); };
      if (reduced() || parked() || typeof c.animate !== 'function') { land(); return undefined; }
      // no scroll of the reader while the chart slides in: the chart moved below the page would add room to scroll into
      // (measured: the wheel still turning at the end of the page took the window 260 px down mid-slide)
      el.style.overflowY = 'hidden';
      const f = wrapFrames();
      const opts: KeyframeAnimationOptions = { duration: WRAP_MS, easing: EASE };
      const a = c.animate([{ transform: f.enter[0] }, { transform: f.enter[1] }], opts);
      const b = pg.animate([{ transform: f.leave[0] }, { transform: f.leave[1] }], opts);
      let done = false;
      a.onfinish = () => { done = true; land(); a.cancel(); b.cancel(); };
      return () => { if (!done) { land(); a.cancel(); b.cancel(); } };
    }
    const r = onGo(state.current, move.to, top, sp);
    state.current = r.next;
    if (r.move) glide(el, move.to);
    return undefined;
  }, [move.n]);
  // the reader's scroll: followed on every scroll event, settled when it ends
  useEffect(() => {
    const el = scroller.current;
    if (!el) return undefined;
    const ends = 'onscrollend' in window;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let finger = false;
    const end = (): void => {
      if (held.current) return;
      clearTimeout(timer);
      const r = onEnd(state.current, el.scrollTop, span(el));
      state.current = r.next;
      if (r.to !== viewRef.current) onViewRef.current(r.to);
      if (r.move) glide(el, r.to);
    };
    // a bar let go: its move is taken in first, a quick press on the track ends before the box's scroll event has told the
    // state where the move began (measured 2026-12-09: a click at the top of the track went back to the page)
    endRef.current = (): void => { state.current = onScroll(state.current, el.scrollTop, span(el)); end(); };
    const idle = (): void => {
      if (ends) return;
      clearTimeout(timer);
      timer = setTimeout(() => { if (!finger && !held.current) end(); }, SETTLE.idleMs);
    };
    const scroll = (): void => {
      state.current = onScroll(state.current, el.scrollTop, span(el));
      if (el.scrollTop > 0) onNearRef.current('page');
      if (el.scrollTop < span(el)) onNearRef.current('chart');
      idle();
    };
    const down = (): void => { finger = true; };
    const up = (): void => { finger = false; idle(); };
    const opts: AddEventListenerOptions = { passive: true };
    el.addEventListener('scroll', scroll, opts);
    el.addEventListener('scrollend', end, opts);
    if (!ends) {
      el.addEventListener('touchstart', down, opts);
      el.addEventListener('touchend', up, opts);
      el.addEventListener('touchcancel', up, opts);
    }
    // a new size (the window, the head growing by a line): the resting view is aligned again
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
      const s = state.current;
      if (s.flight !== null || s.start !== null) return;
      el.scrollTop = topOf(s.rest, span(el));
      state.current = scrollRest(s.rest, span(el));
    }) : null;
    ro?.observe(el);
    return () => {
      clearTimeout(timer);
      el.removeEventListener('scroll', scroll);
      el.removeEventListener('scrollend', end);
      el.removeEventListener('touchstart', down);
      el.removeEventListener('touchend', up);
      el.removeEventListener('touchcancel', up);
      ro?.disconnect();
    };
  }, []);
  const box = (el: HTMLDivElement | null): void => {
    root.current = el;
    if (typeof boxRef === 'function') boxRef(el);
    else if (boxRef) boxRef.current = el;
  };
  return (
    <div ref={box} className="relative min-h-0 w-full flex-1" data-fund-scroll={view}>
      {open && <GutterScrollbars box={scroller} virtual={virtual} />}
      <div ref={scroller} className="scrollbar-hidden absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain" data-fund-scroller>
        <section ref={chartEl} className="flex h-full flex-col gap-2" data-fund-view="chart" inert={view !== 'chart'} aria-hidden={view !== 'chart' || undefined}>
          <div className="min-h-0 flex-1">{chart}</div>
          {hasPage && <button type="button" data-fund-rail title={railTitle} aria-label={railTitle} className={RAIL}
            onClick={onRail} onPointerEnter={() => onNear('page')} onFocus={() => onNear('page')}>{railLabel} ↓</button>}
        </section>
        {hasPage && <section ref={pageEl} className="relative h-full" data-fund-view="page" inert={view !== 'page'} aria-hidden={view !== 'page' || undefined}>{page}</section>}
      </div>
    </div>
  );
}
