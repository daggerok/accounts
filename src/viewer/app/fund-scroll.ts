/// <reference lib="esnext" />
// The Fundamentals window as one scroll from the charts down to the Stocks ticker page (owner 2026-12-08: "smoother scroll
// down without jumping from trading vire charts into fundamentals", "now we kind of jump from TV int ofundamentals", "adn
// not scrolling"): the charts on top, the page under them, both kept drawn in one real scroll box. The browser moves the
// box under the wheel, the trackpad and the finger; when the reader's scroll ends, the rule here picks the view to rest on:
// moved far enough from where the gesture began -> on in that direction, else back. A smooth scroll of ours finishes the
// move. The pill, the rail and the Stocks page (its Chart pill, its top, its end: app/frame-loading.ts readEmbedGo) ask for
// a view; back from the end of the page the chart comes in from below, as a new start
import type { EmbedGoFrom } from './frame-loading';
import type { FundView } from './tv-chart';

/** what asked for a view: the pill, the rail under the charts, or the Stocks page (its Chart pill, its top, its end) */
export type ScrollWhy = 'pill' | 'rail' | EmbedGoFrom;
/** one asked move; n grows by one per ask, 0 = nothing asked yet */
export interface ScrollMove { to: FundView; why: ScrollWhy; n: number }
/**
 * part of the height, the least and the most px a gesture must travel to go on (the most: one wheel notch of 100 px still
 * goes on in a tall window, measured 2026-12-08 at 1170 px: 12% was 125 px and a notch returned); px within which a view
 * counts as aligned; idle ms that end a scroll where `scrollend` is missing
 */
export const SETTLE = { part: 0.12, least: 48, most: 96, near: 2, idleMs: 150 } as const;
/** the slide of the chart coming in from below after the end of the page */
export const WRAP_MS = 320;

/** span = scrollHeight - clientHeight of the scroller: the scrollTop of the page view */
export const topOf = (view: FundView, span: number): number => (view === 'page' ? span : 0);
export const aligned = (top: number, view: FundView, span: number): boolean => Math.abs(top - topOf(view, span)) < SETTLE.near;
export const settleLeast = (span: number): number => Math.min(SETTLE.most, Math.max(SETTLE.least, Math.round(span * SETTLE.part)));
/** moved = scrollTop now minus scrollTop at the gesture start; rest = the view to return to */
export function settleTo(moved: number, span: number, rest: FundView): FundView {
  const least = settleLeast(span);
  if (moved >= least) return 'page';
  if (moved <= -least) return 'chart';
  return rest;
}

/** rest: the view to return to; start: scrollTop where the reader's gesture began (null: none); flight: the view a smooth scroll of ours is heading to (null: none); last: the last scrollTop seen */
export interface ScrollState { rest: FundView; start: number | null; flight: FundView | null; last: number }
export const scrollRest = (view: FundView, span: number): ScrollState => ({ rest: view, start: null, flight: null, last: topOf(view, span) });

/** a scroll event */
export function onScroll(s: ScrollState, top: number, span: number): ScrollState {
  if (s.flight !== null) {
    const want = topOf(s.flight, span) - s.last;
    const moved = top - s.last;
    // more than 1 px against our own smooth scroll: the reader took over
    if (Math.abs(moved) > 1 && moved * want < 0) return { rest: s.flight, start: s.last, flight: null, last: top };
    return { ...s, last: top };
  }
  return { ...s, start: s.start ?? s.last, last: top };
}

/** the scroll ended: the view to rest on and whether a smooth scroll must still take it there */
export function onEnd(s: ScrollState, top: number, span: number): { next: ScrollState; to: FundView; move: boolean } {
  const to = s.flight ?? (s.start === null ? s.rest : settleTo(top - s.start, span, s.rest));
  if (aligned(top, to, span)) return { next: scrollRest(to, span), to, move: false };
  return { next: { rest: to, start: null, flight: to, last: top }, to, move: true };
}

/** a view was asked for (pill, rail, Stocks) */
export function onGo(s: ScrollState, to: FundView, top: number, span: number): { next: ScrollState; move: boolean } {
  if (aligned(top, to, span)) return { next: scrollRest(to, span), move: false };
  return { next: { rest: to, start: null, flight: to, last: top }, move: true };
}

/** back from the end of the page: the chart slides in from below instead of scrolling up through the page */
export const wraps = (why: ScrollWhy, to: FundView, top: number, span: number): boolean => why === 'bottom' && to === 'chart' && span > 0 && aligned(top, 'page', span);
/** from and to transforms while the scroller stays on the page view: the chart section (laid out above) passes from under the window into it, the page leaves upward */
export const wrapFrames = (): { enter: [string, string]; leave: [string, string] } => ({ enter: ['translateY(200%)', 'translateY(100%)'], leave: ['translateY(0)', 'translateY(-100%)'] });
