/// <reference lib="esnext" />
import { scrollEdges } from '../../shared/edge-scroll';
import { moreBelow, scrolledUnder } from './footer-fade';

// The fade at the edges of a box that scrolls inside a window, a panel or a card (index.css .scroll-fade; owner
// 2026-12-25: "and where we have this contents scrolling"): what goes under the head above the box, or under the strip
// below it, comes out softly. The box itself is masked, so it fits any background behind it

/** the place a head and a foot stuck inside the box take: the fade starts after them, they stay sharp */
export type Stuck = { head: number; foot: number };
type Part = { position: string; height: number } | null;
const stuckHeight = (p: Part): number => (p && p.position === 'sticky' ? p.height : 0);
export const stuckParts = (head: Part, foot: Part): Stuck => ({ head: stuckHeight(head), foot: stuckHeight(foot) });

const part = (el: HTMLElement | null): Part => (el ? { position: getComputedStyle(el).position, height: el.offsetHeight } : null);

/** Positions (ui/Positions.tsx) shows its side fade on a phone and a tablet only (owner 2026-12-27), the shared tables everywhere */
const SMALL = '(max-width: 1023.98px), (hover: none)';
const small = (): boolean => { try { return globalThis.matchMedia?.(SMALL).matches ?? false; } catch { return false; } };
const fadesSide = (table: HTMLTableElement | null | undefined): boolean => !!table && (table.classList.contains('pin-first') || (table.classList.contains('pos-table') && small()));

/** a table whose first column stays in place (index.css .pin-first): what of it waits at the right, what went under that column */
export const sideMarks = (left: number, view: number, full: number): { side: boolean; past: boolean } => { const e = scrollEdges(left, view, full); return { side: e.right, past: e.left }; };

function mark(el: HTMLElement): void {
  // a box that scrolls only on a phone lies open on a wider screen
  const scrolls = getComputedStyle(el).overflowY !== 'visible';
  el.toggleAttribute('data-under', scrolls && scrolledUnder(el.scrollTop));
  el.toggleAttribute('data-more', scrolls && moreBelow(el.scrollTop, el.clientHeight, el.scrollHeight));
  const table = el.querySelector<HTMLTableElement>(':scope > table');
  const wide = fadesSide(table) ? sideMarks(el.scrollLeft, el.clientWidth, el.scrollWidth) : null;
  if (wide) el.style.setProperty('--side-view', `${el.clientWidth}px`);
  el.toggleAttribute('data-side', !!wide?.side);
  el.toggleAttribute('data-past', !!wide?.past);
  const { head, foot } = stuckParts(part(table?.tHead ?? null), part(table?.tFoot ?? null));
  el.style.setProperty('--stuck-head', `${head}px`);
  el.style.setProperty('--stuck-foot', `${foot}px`);
}

/** Keeps the marks of one box true while it scrolls and while it or its content changes size; also a ref as it is: ref={watchScrollFade} */
export function watchScrollFade(el: HTMLElement | null): (() => void) | undefined {
  if (!el) return undefined;
  const read = (): void => mark(el);
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
  const watch = (): void => { ro?.observe(el); for (const child of Array.from(el.children)) ro?.observe(child); };
  const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => { watch(); read(); });
  el.addEventListener('scroll', read, { passive: true });
  // rows that slide in make the box longer for a moment, and no size changes when they land
  el.addEventListener('animationend', read);
  el.addEventListener('transitionend', read);
  watch();
  mo?.observe(el, { childList: true });
  read();
  return () => { el.removeEventListener('scroll', read); el.removeEventListener('animationend', read); el.removeEventListener('transitionend', read); ro?.disconnect(); mo?.disconnect(); };
}
