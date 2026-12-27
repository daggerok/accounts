/// <reference lib="esnext" />
// Pages that are ONE page (owner 2026-12-21: "we simply change tabs but page is the same", "by clicking on summary or
// categories we just jumping into specific page location", "single page and these are only like href"): Summary with
// Metrics, Categories, Growth analytics, Top dividend stocks, Dividends analytics, Dividend calendar and Taxes right below it, in the same scroll box. The tabs are anchors: they follow the part on screen and a click on
// one scrolls to its part. CHAIN is the one list of them, in the order of the tabs; more pages are added by adding their
// ids here.
import type { Page } from './pages';

export const CHAIN: readonly Page[] = ['summary', 'metrics', 'categories', 'growth', 'rating', 'dividends', 'calendar', 'taxes'];

/** the parts of the one page that have data, in the order of the chain */
export const chainOf = (visible: readonly Page[], chain: readonly Page[] = CHAIN): Page[] => chain.filter((p) => visible.indexOf(p) >= 0);

/**
 * The part that is on screen (scroll-spy). `tops` are the distances, in pixels, of the top of each part from the reading
 * line under the tabs (negative: the part's top is already above the line), in the order of the parts; `view` is the
 * height of the screen under that line. A part takes over once its top is within a third of the screen of the line, so
 * the address never names a part of which only a strip is left above the next one. It never has to come nearer than half
 * of the part before it: a click that puts a short part on the line keeps that part lit. At the very end of a scrolled
 * page it is the last part, so a short last part still lights its tab. A page that is not scrolled is on its first part
 */
export function activePart(tops: readonly number[], atEnd: boolean, scrolled: boolean, view: number): number {
  if (tops.length === 0) return -1;
  if (!scrolled) return 0;
  if (atEnd) return tops.length - 1;
  let at = 0;
  // less than a pixel short of the line is on it: a scroll lands on whole pixels
  for (let i = 1; i < tops.length; i++) if (tops[i] <= Math.max(1, Math.min(view / 3, (tops[i] - tops[i - 1]) / 2))) at = i;
  return at;
}

/**
 * The height kept for a part whose chunk is still coming (share of the screen): the whole screen, so what is below it is
 * never seen moving away when it arrives, and the last part can stand at its place before it is there
 */
export const RESERVE_VH = 100;

/** a click on a tab scrolls the page this fast, in ms (owner 2026-12-21: "must be very very fast scrolls"); instant under reduced motion */
export const TAB_SCROLL_MS = 180;
/** how long a part jumped to is kept in place while the parts of the one page still arrive, in ms */
export const HOLD_MS = 8000;
/**
 * How the page gets to the part asked for. `fresh`: the one page was not on the screen before (the app opened on this
 * address, or another page was left); `late`: the part came after the others of an opening page (isLate); `scrolled`: the
 * page is not at its top; `still`: reduced motion. A fresh page stands at its part at once: a glide went to a place counted
 * while the parts above were empty, and the page moved again as they came. A reader who scrolls already is not pulled to
 * a part that came late. Everything else, a tab above all, glides
 */
export function jumpKind(s: { fresh: boolean; late: boolean; scrolled: boolean; still: boolean }): 'glide' | 'atOnce' | 'stay' {
  if (s.late && s.scrolled) return 'stay';
  return s.fresh || s.late || s.still ? 'atOnce' : 'glide';
}

/** the part asked for was not among the parts drawn so far, and the one page came less than HOLD_MS ago (Taxes waits for its own store) */
export const isLate = (page: Page, before: readonly Page[], age: number): boolean => before.length > 0 && before.indexOf(page) < 0 && age < HOLD_MS;
/** ease-out (cubic): `t` is the share of the time gone, 0 to 1; the result is the share of the way done */
export const easeOut = (t: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

/**
 * The place of Combined | Separate in the tabs panel. It shows with Summary; on the other parts of the one page it is
 * held, unseen: the scroll-spy moves the tab from Summary while the finger scrolls, and a panel that lost the switch got
 * 28 px shorter on a phone, so the cards under it jumped (a phone's browser has no scroll anchoring)
 */
export function summarySwitchSlot(page: Page | null, visible: readonly Page[]): 'shown' | 'held' | 'none' {
  if (page === 'summary') return 'shown';
  const parts = chainOf(visible);
  return page !== null && parts.indexOf('summary') >= 0 && parts.indexOf(page) >= 0 ? 'held' : 'none';
}
