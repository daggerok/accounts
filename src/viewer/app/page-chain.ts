/// <reference lib="esnext" />
// Pages that scroll into each other (owner 2026-12-21: "we should switch from Summary to Categories automatically as we
// scroll down and Summary page view finished, so we will see kind of single page scroll in between these two pages").
// CHAIN is the one list of them, in the order of the tabs; more pages are added by adding their ids here.
import type { Page } from './pages';

export const CHAIN: readonly Page[] = ['summary', 'categories'];

export type Direction = 'down' | 'up';
/** which edges of the page the scroll position touches (a page that fits without scrolling touches both) */
export interface Edges { top: boolean; bottom: boolean }

/** the edges of a scroll box; one pixel of slack for fractional scroll positions */
export const edgesOf = (top: number, viewport: number, total: number): Edges => ({ top: top <= 1, bottom: top + viewport >= total - 1 });

/**
 * The page a scroll past the edge leads to: the next one of the chain going down from its bottom edge, the one before
 * going up from its top edge. null: not in the chain, no neighbour, the neighbour has no data (not in `visible`), or the
 * page is not at that edge
 */
export function chainTarget(page: Page, dir: Direction, edges: Edges, visible: readonly Page[], chain: readonly Page[] = CHAIN): Page | null {
  const i = chain.indexOf(page);
  if (i < 0) return null;
  if (dir === 'down' ? !edges.bottom : !edges.top) return null;
  const next = chain[i + (dir === 'down' ? 1 : -1)];
  return next && visible.indexOf(next) >= 0 ? next : null;
}

/** the push of the wheel needed past the edge, in pixels, and the quiet time that starts a new gesture, in ms */
export const PUSH = 80;
export const QUIET = 150;

/** what the wheel gesture knows: when its last event came, whether it started at the edge, the push gathered past it */
export interface Wheel { at: number; armed: boolean; push: number }
export const WHEEL0: Wheel = { at: -Infinity, armed: false, push: 0 };

/**
 * One wheel event. A gesture (events closer than QUIET) counts only when it began at the edge it pushes against, so a
 * scroll that ran into the end, or its inertia, never carries on to the next page; the push of events past the edge
 * builds up to PUSH, then `go` is the direction to leave in. A change of direction starts the push again
 */
export function wheelStep(w: Wheel, now: number, delta: number, edges: Edges): { wheel: Wheel; go: Direction | null } {
  const dir: Direction = delta > 0 ? 'down' : 'up';
  const atEdge = dir === 'down' ? edges.bottom : edges.top;
  const fresh = now - w.at > QUIET;
  const armed = fresh ? atEdge : w.armed && atEdge;
  const push = armed ? (fresh || Math.sign(w.push) !== Math.sign(delta) ? 0 : w.push) + delta : 0;
  if (armed && Math.abs(push) >= PUSH) return { wheel: { at: now, armed: false, push: 0 }, go: dir };
  return { wheel: { at: now, armed, push }, go: null };
}

/** a finger drag of this many pixels past the edge it started at leaves the page */
export const DRAG = 60;
/** a touch: `start` and `now` are the y positions, `edges` those at the start; the drag up the screen is a scroll down */
export function touchStep(start: number, now: number, edges: Edges): Direction | null {
  const moved = start - now;
  if (moved >= DRAG && edges.bottom) return 'down';
  if (moved <= -DRAG && edges.top) return 'up';
  return null;
}
