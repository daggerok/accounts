/// <reference lib="esnext" />
import { useEffect, useRef, useState } from 'react';
import { shieldRearm, shieldUp, shieldWheel } from '../app/tv-shield';

// A see-through shield over one TradingView chart (app/tv-shield.ts, owner 2026-12-08: "with щит"): put inside the chart's
// own box (positioned), after the chart. While up, a wheel down goes to the page (`onPage`), a wheel up does nothing, and
// the hint says how to zoom; a click takes it down for this chart only, so the wheel and drags reach TradingView. It goes up
// again when the pointer shows up outside the chart, on Esc, and when `resetOn` changes (the window's view). Only for a
// mouse or a trackpad (pointer: fine): a touch screen never sees it. `on`: the switch of the window's head (prefs.tvShield);
// off, no shield and no hint, the wheel zooms the chart as before
export function TvShield({ on, onPage, hint, resetOn }: { on: boolean; onPage: () => void; hint: string; resetOn: unknown }) {
  const [armed, setArmed] = useState(true);
  const up = shieldUp(on, armed);
  const shield = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLSpanElement>(null);
  const page = useRef(onPage);
  page.current = onPage;
  useEffect(() => { setArmed(true); }, [resetOn]);
  // a wheel listener of our own: React's is passive and cannot keep the wheel from scrolling the window
  useEffect(() => {
    const el = shield.current;
    if (!up || !el) return undefined;
    const onWheel = (e: WheelEvent): void => {
      const what = shieldWheel(true, e.deltaY);
      if (what === 'pass') return;
      e.preventDefault();
      if (what === 'page') page.current();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [up]);
  // down: TradingView's frame keeps the pointer's moves while over it, so any move seen in this page outside the chart's
  // box means the pointer left the chart
  useEffect(() => {
    if (!on || armed) return undefined;
    const chart = spot.current?.parentElement;
    const onMove = (e: PointerEvent): void => { if (chart && shieldRearm(chart.getBoundingClientRect(), e.clientX, e.clientY)) setArmed(true); };
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') setArmed(true); };
    document.addEventListener('pointermove', onMove, true);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointermove', onMove, true); window.removeEventListener('keydown', onKey); };
  }, [on, armed]);
  if (!up) return <span ref={spot} hidden data-tv-shield-off />;
  return (
    <div ref={shield} aria-hidden className="group absolute inset-0 z-[2] hidden select-none [@media(pointer:fine)]:block" data-tv-shield
      onPointerDown={(e) => { if (e.button !== 0) return; e.preventDefault(); setArmed(false); }}>
      <span className="pointer-events-none absolute bottom-3 left-1/2 w-max max-w-[90%] -translate-x-1/2 rounded-md bg-white/85 px-2 py-0.5 text-center text-xs text-slate-500 opacity-0 transition-opacity group-hover:opacity-100 motion-reduce:transition-none dark:bg-slate-900/85 dark:text-slate-400" data-tv-shield-hint>{hint}</span>
    </div>
  );
}
