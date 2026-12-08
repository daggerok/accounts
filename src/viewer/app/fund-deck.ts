/// <reference lib="esnext" />
// The Fundamentals window as a deck of two views (owner 2026-12-08: "when we r scrolled fully up, first what I want to see
// is our Chart tab first with trading view tab, and then we scrolling down we want to see what we currently see on top
// (fundamentals charts) ... or when fully down i want you to switch and start over to our Chart tab (view) again"): the
// charts on top, the Stocks ticker page under them, both kept drawn. The way down is the rail under the charts (a wheel
// down, a click, a swipe up) or the pill; the way back is the pill, or the Stocks page asking for the chart (its Chart
// pill, a pull past its top, a pull past its end: app/frame-loading.ts readEmbedGo). Back from the end of the page, the
// chart comes in from below, as a new start
import type { EmbedGoFrom } from './frame-loading';
import type { FundView } from './tv-chart';

/** how long a slide between the views takes */
export const DECK_MS = 320;
/** what moved the deck: the pill, the rail under the charts, or the Stocks page (its Chart pill, its top, its end) */
export type DeckWhy = 'pill' | 'rail' | EmbedGoFrom;
/** down to the page, up to the chart, or around: from the end of the page to the chart coming in from below */
export type DeckMove = 'down' | 'up' | 'wrap';

/** the move from one view to another, or null when the view stays */
export function deckMove(from: FundView, to: FundView, why: DeckWhy): DeckMove | null {
  if (from === to) return null;
  if (to === 'page') return 'down';
  return why === 'bottom' ? 'wrap' : 'up';
}

/** where the view coming in starts and where the view going out ends: down and around come in from below */
export function deckFrames(move: DeckMove): { enter: string; leave: string } {
  return move === 'up' ? { enter: 'translateY(-100%)', leave: 'translateY(100%)' } : { enter: 'translateY(100%)', leave: 'translateY(-100%)' };
}

/** a wheel over the rail moves down to the page only when it turns down */
export const railGo = (deltaY: number): boolean => deltaY > 0;
