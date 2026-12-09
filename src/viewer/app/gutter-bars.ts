/// <reference lib="esnext" />
/**
 * The scrollbars of a table box drawn outside its card, in the page's gutters (owner 2026-12-02: "I wanted it to be here"
 * - the strip right of the cards, "same with horizontal scroll", "it can be here" - the footer strip under them, "so we
 * will have more space for app and scrolls will not decrease a size or clash some values"): the box hides its own
 * scrollbars and takes their room, ui/GutterScrollbars.tsx draws these. The vertical bar runs in both side gutters (owner:
 * "in case we are looking at the table's left part ... easier to hold and scroll on that side"), the horizontal one under
 * and above the card ("same we can do for top horizontal scroll"). Where each bar lies and how long its thumb is
 */
export interface Rect { left: number; top: number; right: number; bottom: number }
/** what the box scrolls: its scroll position, its content size and its visible size */
export interface Scroll { top: number; left: number; height: number; width: number; clientHeight: number; clientWidth: number }
/**
 * A track: `cross` the middle of the gutter across the bar (x of a vertical one, y of a horizontal one), `start` and
 * `len` the track along the bar, `thumb` the thumb's length and `at` its offset from the track's start
 */
export interface Bar { cross: number; start: number; len: number; thumb: number; at: number }
export const MIN_THUMB = 24;

function bar(cross: number, from: number, to: number, pos: number, content: number, client: number): Bar | null {
  const len = to - from;
  const max = content - client;
  if (len <= 0 || max < 1) return null;
  const thumb = Math.min(len, Math.max(MIN_THUMB, (len * client) / content));
  const at = (len - thumb) * Math.min(1, Math.max(0, pos / max));
  return { cross, start: from, len, thumb, at };
}

/**
 * `box`: the scrolling box, `frame`: its card, `view`: the window. The gutters are what lies between the card and the
 * window's edges; the vertical bar runs in the middle of the right one (`v`) and of the left one (`l`) along the visible
 * part of the box. The horizontal one runs in the middle of the gutter under the card (`h`), or of the bottom strip of the
 * window (the footer) while the card goes on below the window, and in the middle of the gutter above the card (`t`) while
 * that gutter is in the window. The strips under and above the card are as tall as the left gutter is wide: the right
 * one may also hold the page's own scrollbar room
 */
export function gutterBars(box: Rect, frame: Rect, view: { width: number; height: number }, s: Scroll): { v: Bar | null; l: Bar | null; h: Bar | null; t: Bar | null } {
  const gap = Math.max(0, view.width - frame.right);
  const from = Math.max(box.top, 0);
  const to = Math.min(box.bottom, view.height);
  const v = bar(frame.right + gap / 2, from, to, s.top, s.height, s.clientHeight);
  const l = frame.left > 0 && v ? { ...v, cross: frame.left / 2 } : null;
  const strip = frame.left > 0 ? frame.left : gap;
  const below = Math.min(frame.bottom, view.height - strip);
  const h = box.bottom > 0 && box.top < view.height
    ? bar((below + view.height) / 2, Math.max(box.left, 0), Math.min(box.right, view.width), s.left, s.width, s.clientWidth)
    : null;
  const t = h && frame.top - strip / 2 >= 0 ? { ...h, cross: frame.top - strip / 2 } : null;
  return { v, l, h, t };
}

/** the scroll position for a thumb moved to `at` along its track (a drag or a press on the track) */
export function scrollFor(b: Bar, at: number, content: number, client: number): number {
  const room = b.len - b.thumb;
  if (room <= 0) return 0;
  return (Math.min(room, Math.max(0, at)) / room) * Math.max(0, content - client);
}

/**
 * Which bars a scroll shows (owner 2026-12-03: "when I scroll down horizontal scroll should not be shown", "only
 * verticals"): a scroll down shows the right and left bars, a scroll sideways the bottom and top ones, a diagonal swipe both
 */
export function movedAxes(before: { top: number; left: number }, now: { top: number; left: number }): { down: boolean; across: boolean } {
  return { down: now.top !== before.top, across: now.left !== before.left };
}

type Bars = { v: Bar | null; l: Bar | null; h: Bar | null; t: Bar | null };
const sameBar = (a: Bar | null, b: Bar | null): boolean =>
  a === b || (!!a && !!b && a.cross === b.cross && a.start === b.start && a.len === b.len && a.thumb === b.thumb && a.at === b.at);
/** true when a measure found the same four bars again, so the state keeps its object and nothing draws */
export const sameBars = (a: Bars, b: Bars): boolean => sameBar(a.v, b.v) && sameBar(a.l, b.l) && sameBar(a.h, b.h) && sameBar(a.t, b.t);

/**
 * Whether a scroll somewhere in the document moves `box` (capture phase hears every scroller): the page itself (the
 * document) and a scroller that holds the box do; a table of another card, a panel body or a list inside the box do not
 */
export function scrollMoves(target: unknown, box: { contains(n: unknown): boolean }): boolean {
  const t = target as { nodeType?: number; contains?: (n: unknown) => boolean } | null;
  if (!t || typeof t !== 'object') return false;
  if (t.nodeType === 9) return true; // the document: the page scrolls
  return (t as unknown) !== box && typeof t.contains === 'function' && t.contains(box);
}
