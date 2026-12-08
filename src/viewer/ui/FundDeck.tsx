/// <reference lib="esnext" />
import { useLayoutEffect, useRef, useState } from 'react';
import { DECK_MS, deckFrames, deckMove, railGo, type DeckWhy } from '../app/fund-deck';
import type { FundView } from '../app/tv-chart';

// The Fundamentals window as two views in one box (app/fund-deck.ts, owner 2026-12-08: "first what I want to see is our
// Chart tab first ... and then we scrolling down we want to see ... fundamentals"): the charts with a rail under them, and
// the Stocks ticker page. Both stay drawn, the one not shown is hidden and inert, so the charts keep their zoom and the page
// its scroll; a change of view slides the new one in (from below going down or around, from above going up), with reduced
// motion asked by the system it simply swaps
const EASE = 'cubic-bezier(.2,.8,.2,1)';
// the rail: a wheel down, a click, Enter or a swipe up on it goes down to the page; hovering or focusing it starts loading
// the page, so it is there when the slide begins; 44 px tall on a touch screen
const RAIL = 'hit flex h-7 w-full flex-none select-none items-center justify-center rounded-lg text-xs font-medium text-slate-500 outline-none transition-colors hover:bg-slate-100 hover:text-slate-900 keys-focus:text-[var(--brand)] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 [@media(pointer:coarse)]:h-11';
// how far a finger moves up on the rail to go down to the page
const SWIPE_PX = 24;

export function FundDeck({ view, why, chart, page, boxRef, onRail, onWarm, railLabel, railTitle }: { view: FundView; why: DeckWhy; chart: React.ReactNode; page: React.ReactNode; boxRef: React.Ref<HTMLDivElement>; onRail: () => void; onWarm: () => void; railLabel: string; railTitle: string }) {
  const [shown, setShown] = useState<FundView | 'both'>(view);
  const root = useRef<HTMLDivElement | null>(null);
  const sections = { chart: useRef<HTMLElement>(null), page: useRef<HTMLElement>(null) };
  const prev = useRef(view);
  const touchY = useRef<number | null>(null);
  useLayoutEffect(() => {
    const from = prev.current;
    prev.current = view;
    const move = deckMove(from, view, why);
    const enter = sections[view].current;
    const leave = sections[view === 'chart' ? 'page' : 'chart'].current;
    const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // a window kept closed (ui/Zoom.tsx keep: hidden and inert) swaps without a slide: opened again, it shows the chart at once
    const parked = !!root.current?.closest('[inert]');
    if (!move || !enter || !leave || typeof enter.animate !== 'function' || reduced || parked) { setShown(view); return undefined; }
    setShown('both');
    const f = deckFrames(move);
    const opts: KeyframeAnimationOptions = { duration: DECK_MS, easing: EASE };
    const a = enter.animate([{ transform: f.enter }, { transform: 'none' }], opts);
    const b = leave.animate([{ transform: 'none' }, { transform: f.leave }], opts);
    let done = false;
    a.onfinish = () => {
      done = true;
      // hidden before its animation lets go, so the view going out never flashes back in place
      leave.style.visibility = 'hidden';
      a.cancel();
      b.cancel();
      setShown(view);
    };
    return () => { if (!done) { a.cancel(); b.cancel(); } };
  }, [view]);
  const box = (el: HTMLDivElement | null): void => {
    root.current = el;
    if (typeof boxRef === 'function') boxRef(el);
    else if (boxRef) boxRef.current = el;
  };
  const hidden = (name: FundView): React.CSSProperties | undefined => (shown !== 'both' && shown !== name ? { visibility: 'hidden' } : undefined);
  return (
    <div ref={box} className="relative min-h-0 w-full flex-1 overflow-hidden" data-fund-deck={view}>
      <section ref={sections.chart} className="absolute inset-0 flex flex-col gap-2" data-deck="chart" inert={view !== 'chart'} aria-hidden={view !== 'chart' || undefined} style={hidden('chart')}>
        <div className="min-h-0 flex-1">{chart}</div>
        <button type="button" data-deck-rail title={railTitle} aria-label={railTitle} className={RAIL}
          onClick={onRail} onWheel={(e) => { if (railGo(e.deltaY)) onRail(); }} onPointerEnter={onWarm} onFocus={onWarm}
          onTouchStart={(e) => { touchY.current = e.touches[0]?.clientY ?? null; onWarm(); }}
          onTouchEnd={(e) => {
            const start = touchY.current;
            touchY.current = null;
            const end = e.changedTouches[0]?.clientY;
            if (start !== null && end !== undefined && start - end > SWIPE_PX) onRail();
          }}>{railLabel} ↓</button>
      </section>
      <section ref={sections.page} className="absolute inset-0 flex flex-col gap-2" data-deck="page" inert={view !== 'page'} aria-hidden={view !== 'page' || undefined} style={hidden('page')}>
        <div className="relative min-h-0 flex-1">{page}</div>
      </section>
    </div>
  );
}
