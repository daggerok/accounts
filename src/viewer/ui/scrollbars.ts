/// <reference lib="esnext" />
/**
 * Scrollbars show only while a box scrolls and for 3 s after it stops (owner 2026-12-02: "show scrolls H and V only when
 * we start scrolling and 3 seconds after stopped ... hide but do not change a page structure and spacing", "on all pages
 * where we have them"): a scroll anywhere (one capturing listener on the document, so boxes drawn later count too) marks
 * that box `is-scrolling` and a timer per box takes the mark off. index.css paints a marked box's scrollbar in the
 * theme's colour and every other one transparent; the scrollbar keeps its room, so nothing moves
 */
export const SCROLL_SHOWN_MS = 3000;
// the browser's timers wrapped: called as a method of another object setTimeout throws "Illegal invocation"
const BROWSER_TIMERS = { set: ((fn: () => void, ms: number) => setTimeout(fn, ms)) as unknown as typeof setTimeout, clear: ((t: ReturnType<typeof setTimeout>) => clearTimeout(t)) as unknown as typeof clearTimeout };
export function revealScrollbars(doc: Document, ms = SCROLL_SHOWN_MS, timers: { set: typeof setTimeout; clear: typeof clearTimeout } = BROWSER_TIMERS): () => void {
  const pending = new WeakMap<Element, ReturnType<typeof setTimeout>>();
  const onScroll = (e: Event): void => {
    const box = e.target === doc ? doc.documentElement : e.target instanceof Element ? e.target : null;
    if (!box) return;
    box.classList.add('is-scrolling');
    const before = pending.get(box);
    if (before !== undefined) timers.clear(before);
    pending.set(box, timers.set(() => { box.classList.remove('is-scrolling'); pending.delete(box); }, ms));
  };
  doc.addEventListener('scroll', onScroll, { capture: true, passive: true });
  return () => doc.removeEventListener('scroll', onScroll, { capture: true });
}
