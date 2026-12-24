/// <reference lib="esnext" />
import { useEffect, useRef, useState } from 'react';
import { panDays, sameWin, zoomDays, type Span, type Win } from '../../shared/viewport';
import type { Placing } from '../app/chart-frame';
import { chartKey, glideToward, typing } from '../app/chart-keys';

/** where the items stand along the time axis, set by the chart on every render (app/chart-frame.ts timeSlots or timePlaces) */
type ChartPlacing = Pick<Placing, 'at' | 'days' | 'perPx' | 'dayAt'>;

interface ChartWindowOptions {
  /** the window drawn now */
  win: Win;
  /** the fewest and the most items a zoom may show (the most: the candles that fit at the floor, the whole line) */
  min: number;
  max: number;
  /** the ⤢ window: a plain wheel zooms; on a card only Ctrl or Cmd + wheel and the trackpad pinch do */
  plainWheel: boolean;
  /** a new window; null = back to the chosen period (a double click) */
  onWin: (win: Win | null) => void;
}

/** a drag or a finger has to move this far before it pans (a click or a tap stays a click or a tap) */
const DRAG_PX = 4;
/** a finger held this long without moving takes the crosshair instead of panning */
const LONG_PRESS_MS = 300;
/**
 * The zoom of a wheel step: exp(delta * this). A mouse notch is about 100 px (1.22 times a notch); the trackpad pinch
 * sends many small steps (Chrome: Ctrl + wheel of a few px each), so a step under PINCH_STEP px counts five times more.
 * A step counts at most WHEEL_CAP px
 */
const WHEEL_ZOOM = 0.002;
const PINCH_ZOOM = 0.01;
const PINCH_STEP = 50;
const WHEEL_CAP = 100;
/** the pixels of a wheel event in DOM_DELTA_LINE mode (Firefox with a mouse) */
const LINE_PX = 16;

type Mode = 'idle' | 'maybe' | 'pan' | 'cross' | 'pinch';

/**
 * Zoom and pan of a chart, the same for the line and the candles, in the card and in ⤢ (plan accounts-candles-plan,
 * phase 4, owner decisions 4 and 5, 2026-12-07). The window math is shared/viewport.ts; this only reads the gestures:
 * - desktop: Ctrl or Cmd + wheel and the trackpad pinch zoom around the pointer (a plain wheel scrolls the page; in ⤢ it
 *   zooms too), a sideways wheel pans, a drag pans, hovering shows the crosshair, a double click goes back to the period
 * - phone: one finger pans, a tap shows the crosshair at that point, a long press then a drag moves it, two fingers
 *   pinch; a vertical swipe still scrolls the page (the chart's touch-action is pan-y)
 * New windows go out at most once an animation frame. Returns the item under the crosshair (an index into the whole
 * series) and the ref the chart fills with its x mapping on every render
 */
export function useChartWindow(box: React.RefObject<HTMLDivElement | null>, o: ChartWindowOptions): { hover: number | null; placing: React.MutableRefObject<ChartPlacing | null> } {
  const [hover, setHover] = useState<number | null>(null);
  const placing = useRef<ChartPlacing | null>(null);
  const opts = useRef(o);
  opts.current = o;
  // the window as the gestures know it: the one drawn, or the one sent and not drawn yet
  const cur = useRef<Win>(o.win);
  const frame = useRef(0);
  if (!frame.current) cur.current = o.win;

  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const pointers = new Map<number, { x: number; y: number }>();
    let mode: Mode = 'idle';
    // anchor: the day a zoom keeps in place; perPx: the days a pixel spanned when the gesture began
    let start = { x: 0, y: 0, win: cur.current, dist: 1, anchor: 0, perPx: 0 };
    let timer = 0;
    let zoomAcc = 0;
    let panAcc = 0;
    let touchShown = false;
    // the pointer's x while it hovers the chart (null = away): a key zoom keeps that day in place
    let overX: number | null = null;

    const left = (clientX: number) => clientX - el.getBoundingClientRect().left;
    const lastDay = (w: Win): number => placing.current?.days[w.to] ?? 0;
    const midDay = (w: Win): number => {
      const days = placing.current?.days;
      return days ? ((days[w.from] ?? 0) + (days[w.to] ?? 0)) / 2 : 0;
    };
    const dayAt = (clientX: number): number | null => {
      const d = Number.isFinite(clientX) ? placing.current?.dayAt(left(clientX)) : undefined;
      return d !== undefined && Number.isFinite(d) ? d : null;
    };
    const itemAt = (clientX: number): number | null => {
      const i = Number.isFinite(clientX) ? placing.current?.at(left(clientX)) : undefined;
      return i !== undefined && Number.isFinite(i) ? i : null;
    };
    const push = (next: Win) => {
      if (sameWin(next, cur.current)) return;
      cur.current = next;
      if (frame.current) return;
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        opts.current.onWin(cur.current);
      });
    };
    // a key's window is not jumped to: the drawn window glides toward the goal, a few frames; any gesture takes over at once
    let goal: Win | null = null;
    let glideFrame = 0;
    const stopGlide = () => {
      goal = null;
      if (glideFrame) { cancelAnimationFrame(glideFrame); glideFrame = 0; }
    };
    const send = (next: Win) => { stopGlide(); push(next); };
    const glideStep = () => {
      glideFrame = 0;
      if (!goal) return;
      push(glideToward(cur.current, goal));
      if (sameWin(cur.current, goal)) goal = null;
      else glideFrame = requestAnimationFrame(glideStep);
    };
    const glideTo = (next: Win) => {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { send(next); return; }
      goal = next;
      if (!glideFrame) glideFrame = requestAnimationFrame(glideStep);
    };
    const zoom = (from: Win, anchor: number, factor: number): Win => {
      const days = placing.current?.days;
      return days ? zoomDays(days, from, anchor, factor, opts.current.min, opts.current.max) : from;
    };
    const pan = (from: Win, px: number, perPx: number): Win => {
      const days = placing.current?.days;
      return days && perPx > 0 ? panDays(days, from, px * perPx) : from;
    };
    const showAt = (clientX: number) => setHover(itemAt(clientX));
    const clearTimer = () => { if (timer) { clearTimeout(timer); timer = 0; } };
    const distance = () => {
      const [a, b] = Array.from(pointers.values());
      return a && b ? Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) : 1;
    };
    const midX = () => {
      const [a, b] = Array.from(pointers.values());
      return a && b ? (a.x + b.x) / 2 : start.x;
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        // two fingers: pinch around the day between them
        clearTimer();
        mode = 'pinch';
        setHover(null);
        start = { ...start, win: cur.current, dist: distance(), anchor: dayAt(midX()) ?? lastDay(cur.current) };
        return;
      }
      if (pointers.size > 2) return;
      mode = 'maybe';
      start = { x: e.clientX, y: e.clientY, win: cur.current, dist: 1, anchor: 0, perPx: placing.current?.perPx ?? 0 };
      if (e.pointerType === 'touch') {
        timer = window.setTimeout(() => {
          timer = 0;
          if (mode !== 'maybe') return;
          mode = 'cross';
          touchShown = true;
          showAt(start.x);
        }, LONG_PRESS_MS);
      }
    };

    const onMove = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      if (p) { p.x = e.clientX; p.y = e.clientY; }
      if (mode === 'pinch') {
        if (pointers.size === 2) send(zoom(start.win, start.anchor, start.dist / distance()));
        return;
      }
      if (mode === 'cross') { showAt(e.clientX); return; }
      if (mode === 'maybe' && p) {
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        if (Math.abs(dx) > DRAG_PX && Math.abs(dx) >= Math.abs(dy)) {
          clearTimer();
          mode = 'pan';
          setHover(null);
          if (e.pointerType === 'mouse') { el.setPointerCapture?.(e.pointerId); el.style.cursor = 'grabbing'; }
        } else if (Math.abs(dy) > DRAG_PX) {
          // a vertical finger is the page's scroll: no long press, the browser cancels the pointer
          clearTimer();
        }
      }
      if (mode === 'pan') {
        // the days under the pointer stay under it: a drag of x pixels moves the window by x pixels of time
        send(pan(start.win, -(e.clientX - start.x), start.perPx));
        return;
      }
      // a mouse over the chart: the crosshair follows it
      if (e.pointerType !== 'touch') overX = e.clientX;
      if (!p && e.pointerType !== 'touch') showAt(e.clientX);
    };

    const onUp = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      clearTimer();
      if (mode === 'pinch') {
        // the second finger up: the gesture is over once every finger is
        if (!pointers.size) mode = 'idle';
        return;
      }
      if (mode === 'maybe' && e.pointerType === 'touch') { touchShown = true; showAt(e.clientX); }
      if (mode === 'pan' && e.pointerType !== 'touch') showAt(e.clientX);
      el.style.cursor = '';
      mode = 'idle';
    };

    const onCancel = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      clearTimer();
      if (!pointers.size) {
        // the browser took the swipe for the page: the crosshair goes away
        if (mode !== 'idle') setHover(null);
        mode = 'idle';
        el.style.cursor = '';
      }
    };

    const onLeave = (e: PointerEvent) => {
      overX = null;
      // a finger lifted leaves the chart too: a tapped crosshair stays until a tap elsewhere
      if (e.pointerType === 'touch' || mode === 'pan') return;
      setHover(null);
    };

    // a tap outside the chart takes the tapped crosshair away
    const onOutside = (e: PointerEvent) => {
      if (touchShown && !el.contains(e.target as Node)) { touchShown = false; setHover(null); }
    };

    const onWheel = (e: WheelEvent) => {
      const unit = e.deltaMode === 1 ? LINE_PX : 1;
      const dx = e.deltaX * unit;
      const dy = e.deltaY * unit;
      const zooms = e.ctrlKey || e.metaKey || opts.current.plainWheel;
      if (Math.abs(dx) > Math.abs(dy)) {
        // sideways: pan (also keeps the Mac's swipe from going back a page)
        e.preventDefault();
        // turned back: the steps kept past the edge are dropped, so the first step back already moves
        if (panAcc * dx < 0) panAcc = 0;
        panAcc += dx;
        const next = pan(cur.current, panAcc, placing.current?.perPx ?? 0);
        // a step too small to bring in a new item is kept for the next one
        if (!sameWin(next, cur.current)) { panAcc = 0; send(next); }
        return;
      }
      if (!zooms) return;
      e.preventDefault();
      if (zoomAcc * dy < 0) zoomAcc = 0;
      zoomAcc += Math.max(-WHEEL_CAP, Math.min(WHEEL_CAP, dy)) * (Math.abs(dy) < PINCH_STEP ? PINCH_ZOOM : WHEEL_ZOOM);
      const anchor = dayAt(e.clientX) ?? lastDay(cur.current);
      const next = zoom(cur.current, anchor, Math.exp(zoomAcc));
      // a step too small to change the count of items is kept for the next one
      if (!sameWin(next, cur.current)) { zoomAcc = 0; send(next); }
    };

    // Safari's trackpad pinch comes as gesture events, not as Ctrl + wheel; a touch pinch is read from the pointers
    let gestureStart = { win: cur.current, anchor: 0 };
    const onGestureStart = (e: Event) => {
      if (pointers.size) return;
      e.preventDefault();
      const g = e as Event & { clientX?: number };
      gestureStart = { win: cur.current, anchor: (g.clientX === undefined ? null : dayAt(g.clientX)) ?? lastDay(cur.current) };
    };
    const onGestureChange = (e: Event) => {
      if (pointers.size) return;
      e.preventDefault();
      const scale = (e as Event & { scale?: number }).scale ?? 1;
      if (scale > 0) send(zoom(gestureStart.win, gestureStart.anchor, 1 / scale));
    };

    // while a finger pans, pinches or drags the crosshair, the page must not scroll under it
    const onTouchMove = (e: TouchEvent) => {
      if ((mode === 'pan' || mode === 'pinch' || mode === 'cross') && e.cancelable) e.preventDefault();
    };

    // hotkeys, only in the ⤢ window (a card shares its page with other charts, so no key could say which one it means)
    const onKey = (e: KeyboardEvent) => {
      if (!opts.current.plainWheel || e.defaultPrevented || typing(e.target)) return;
      const act = chartKey(e);
      if (!act) return;
      e.preventDefault();
      if (act.kind === 'reset') { onDouble(); return; }
      // a key press builds on the goal still gliding, so a held key keeps going instead of restarting
      const base = goal ?? cur.current;
      if (act.kind === 'latest') { glideTo(pan(base, Infinity, 1)); return; }
      if (act.kind === 'zoom') {
        const anchor = (overX === null ? null : dayAt(overX)) ?? midDay(base);
        glideTo(zoom(base, anchor, act.factor));
        return;
      }
      const days = placing.current?.days;
      if (!days) return;
      glideTo(panDays(days, base, act.share * (days[base.to]! - days[base.from]!)));
    };

    const onDouble = () => {
      stopGlide();
      if (frame.current) { cancelAnimationFrame(frame.current); frame.current = 0; }
      opts.current.onWin(null);
    };

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);
    el.addEventListener('pointerleave', onLeave);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('gesturestart', onGestureStart);
    el.addEventListener('gesturechange', onGestureChange);
    el.addEventListener('dblclick', onDouble);
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimer();
      stopGlide();
      if (frame.current) { cancelAnimationFrame(frame.current); frame.current = 0; }
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onCancel);
      el.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
      el.removeEventListener('dblclick', onDouble);
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [box]);

  return { hover, placing };
}

/**
 * The zoom's span of dates of a chart: the caller's when it passes `onSpan` (ui/BalanceChart.tsx keeps it for the ↺ of
 * its controls row and resets it on a period or scope change), else the chart's own
 */
export function useSpan(span: Span | null | undefined, onSpan?: (span: Span | null) => void): [Span | null, (span: Span | null) => void] {
  const [own, setOwn] = useState<Span | null>(null);
  return onSpan ? [span ?? null, onSpan] : [own, setOwn];
}
