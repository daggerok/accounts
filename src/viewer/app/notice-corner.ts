/// <reference lib="esnext" />
// Where the 🔔 popups appear (ui/Notices.tsx; owner 2026-12-03: "add config in user preferences for toasts notifications
// location top right (default) bottom right and other 2 for left side"), chosen next to 🔔 in ⚙️ Settings. At the top
// they lie over that end of the navbar, at the bottom in the window's corner above the footer

export type NoticeCorner = 'top-right' | 'bottom-right' | 'top-left' | 'bottom-left';
export const NOTICE_CORNERS: readonly NoticeCorner[] = ['top-right', 'bottom-right', 'top-left', 'bottom-left'];

/** a saved corner back; anything else is the top right */
export const asNoticeCorner = (v: unknown): NoticeCorner => (NOTICE_CORNERS.indexOf(v as NoticeCorner) >= 0 ? (v as NoticeCorner) : 'top-right');

/** the popups top to bottom from the list kept oldest first: the newest is always the one nearest its corner */
export const noticeOrder = <T>(oldestFirst: readonly T[], corner: NoticeCorner): T[] =>
  (corner === 'bottom-right' || corner === 'bottom-left' ? oldestFirst.slice() : oldestFirst.slice().reverse());

/** the arrow of a corner, its pill in Settings */
export const CORNER_ARROW: Record<NoticeCorner, string> = { 'top-right': '↗', 'bottom-right': '↘', 'top-left': '↖', 'bottom-left': '↙' };

/** a box on the screen, as getBoundingClientRect gives it */
export type Rect = { top: number; left: number; right: number; width: number };
/** where the top popups stand on the screen (position fixed): their top, the side they hug and their width */
export type TopSpot = { top: number; side: number; width: number };
/** the popups are at most this wide (26rem) */
export const NOTICE_MAX_WIDTH = 416;

/**
 * The top popups over that end of the navbar, as a fixed box (owner 2026-11-25: "put the popup over the right end of the
 * navbar"), so a ⤢ window or a scrolled phone page never hides them (review UX1, 2026-12-08). `nav` is the navbar's box,
 * `offset` the room the script update message under it takes (--notices-top), `gutter` the page gutter (16 px, 24 px
 * from lg). The top follows the navbar but never goes above the gutter: when the navbar scrolled away (a phone's
 * Summary) or is folded (a phone's Positions) the popups stand one gutter from the top of the window. `side` is the
 * distance from the window's right edge for a right corner, from its left edge for a left one. A navbar with no width
 * (not drawn) gives the window's width less the gutters
 */
export function topNoticeSpot(nav: Rect, viewportWidth: number, offset: number, gutter: number, corner: NoticeCorner): TopSpot {
  const drawn = nav.width > 0;
  const left = corner === 'top-left' || corner === 'bottom-left';
  const side = !drawn ? gutter : Math.max(0, left ? nav.left : viewportWidth - nav.right);
  const room = drawn ? nav.width : Math.max(0, viewportWidth - 2 * gutter);
  return { top: Math.max(nav.top + offset, gutter), side, width: Math.min(NOTICE_MAX_WIDTH, room) };
}

/** the same spot, nothing moved: no new draw */
export const sameSpot = (a: TopSpot | null, b: TopSpot): boolean => !!a && a.top === b.top && a.side === b.side && a.width === b.width;
