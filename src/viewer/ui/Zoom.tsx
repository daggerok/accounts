import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { finePointer, openingFocus, trapIndex } from '../app/focus';
import { t } from '../app/i18n';
import { frameKeys } from './frameKeys';
import { CORNER_BUTTON, CloseIcon } from './icons';
import { GutterScrollbars } from './GutterScrollbars';
import { ZOOM_SETTLED } from '../app/gutter-bars';
import { Z } from './layers';

// A card or a chart drawn big on top of the page (owner 2026-11-23: maximize and minimize for every plate where it makes
// sense; ✕, a click anywhere outside or Esc puts it back). Zoom in and out (owner 2026-11-24: "I want to see some
// animations"): the window grows out of the card it came from and shrinks back into it, the page dims under it; with
// reduced motion asked by the system it simply appears. `tools` sit next to the title, like on the card
export const ZOOM_EASE = 'cubic-bezier(.2,.8,.2,1)';
export const ZOOM_MS = 280;
// every window is the full screen view (owner 2026-12-05: "fix should make it full screen view"): the whole window but the gutter,
// so a chart in it can take all the height (ui/BalanceChart.tsx), the Guide too (owner 2026-12-09), and the Positions
// columns window (owner 2026-12-12: it stayed a window of its own size, about 14 rows, with the screen around it empty)
// the full screen view never scrolls as a whole (owner 2026-12-08: "same for positions and other zoomed cards", "use as
// much as possible on our screens"): its head stays, the body under it takes every pixel down to the bottom padding and
// scrolls itself; a chart, a frame or a table box in it takes that room with `min-h-0 flex-1` (pattern zoom-window)
// the tools of a head; a card's zoom keeps them at the right next to ✕
const TOOLS = '-my-1 flex items-center gap-2';
const CARD_TOOLS = 'order-3 w-full flex-wrap justify-end sm:order-2 sm:ml-auto sm:w-auto';
// a `flow` head (the Fundamentals window, owner 2026-12-09): from sm up three columns, side | tools | side with equal
// sides (`side` px at least, the rest shared), so the tools stand in the true centre whatever the length of the name;
// the tools column is as wide as its content and gives way (its strip scrolls) when the sides are at their least.
// A phone: the title, `sub` and ✕ on the first line, the tools centred on the second, one line that never wraps
const FLOW_HEAD = 'sm:grid sm:grid-cols-[minmax(var(--zoom-side,0px),1fr)_minmax(0,auto)_minmax(var(--zoom-side,0px),1fr)]';
const FLOW_TITLE = 'contents sm:flex sm:min-w-0 sm:items-center sm:gap-x-3';
// min-h-7: the sections strip is 28 px (its scroll row keeps 2 px of room for the focus ring), the chart controls 24 px
// on a phone (no switch there): the line keeps 28 px on both views, so the head never changes height (measured 52 vs 56)
const FLOW_TOOLS = 'order-3 min-h-7 w-full min-w-0 flex-nowrap justify-center sm:order-2 sm:w-auto';
/** the look of the smaller line after a window's title (`sub`), also for measuring it in an invisible copy */
export const ZOOM_SUB = 'text-sm text-muted';

// what Tab can reach inside the window: no disabled controls, no tabindex -1 (the ‹ › of a strip), nothing inert or hidden
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]';
const focusables = (root: HTMLElement): HTMLElement[] =>
  Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.tabIndex >= 0 && !el.closest('[inert]') && el.getClientRects().length > 0);

/** the window is the last one drawn of the open ones: the one on top, the only one that answers the keys */
const onTop = (el: HTMLElement | null): boolean => {
  const open = Array.from(document.querySelectorAll<HTMLElement>('[data-chart-zoom]:not([data-parked]):not([data-zoom-shut])'));
  return !el || open[open.length - 1] === el;
};

// `heading`: what the title line shows when it is more than the words of `title` (a link); `flow` (the Fundamentals window,
// owner 2026-12-08: "we want to have "CBOE ↗", then "Cboe Global Markets, Inc.", then in a middle "Chart | Fundamentals"
// options ... and then [✕] to the very right end", 2026-12-09: "whoole the panel must be located in the mid of the page"):
// from sm up one line of three columns, side | tools | side with equal sides, so the tools stand in the true centre: the
// title and `sub` (a smaller line after it, cut with an ellipsis, the whole of it in the tooltip) in the left side, ✕ at
// the far end of the right one; on a phone the title, `sub` and ✕ on the first line, the tools centred on the second
// `side`: the least width in px of each side column of a `flow` head; the caller measures its title
// `end` (a `flow` head): what stands before ✕ at the far end of the right side (the period and view switches of the Fundamentals
// window); Tab order: the tools, `end`, ✕
// `keep`: closed, the window stays drawn but hidden (visibility, the same size, no events), so what lives in its frames
// keeps its state for the next open (the TradingView charts' zoom and position, owner 2026-12-03: "next time I open (if not
// pressed on ↻) the config for these charts should stay the same as it was before I closed"); a frame cannot be moved or
// read, only kept
export function Zoom({ open, title, onClose, children, tools, origin, heading, flow, sub, keep, side = 0, end, focusOn }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode; tools?: React.ReactNode; origin?: React.RefObject<HTMLElement | null>; heading?: React.ReactNode; flow?: boolean; sub?: string; keep?: boolean; side?: number; end?: React.ReactNode; focusOn?: string }) {
  const [mounted, setMounted] = useState(open);
  // opened at least once: before that nothing is drawn, a kept window loads its frames only when first opened
  const [opened, setOpened] = useState(open);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) { setMounted(true); setOpened(true); } }, [open]);
  useLayoutEffect(() => {
    const p = panel.current;
    const b = back.current;
    if (!mounted || !p || !b) return undefined;
    if (typeof p.animate !== 'function') { if (!open) setMounted(false); return undefined; }
    // from the card's box to the window's box: translate and scale from the top left corner
    const to = p.getBoundingClientRect();
    const from = origin?.current?.getBoundingClientRect();
    const start: Keyframe = from && to.width && to.height
      ? { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`, opacity: 0 }
      : { transform: 'scale(.95)', opacity: 0 };
    const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const opts: KeyframeAnimationOptions = { duration: reduced ? 0 : ZOOM_MS, easing: 'linear', fill: 'both' };
    const end: Keyframe = { transform: 'none', opacity: 1 };
    // the window stays solid while it moves and only fades in the quarter next to the card (owner 2026-11-24: it was too
    // transparent while shrinking on Esc); opacity has its own keyframe at 25% or 75%, the transform runs straight through
    // the easing sits on the first keyframe, so it shapes the move while the time runs linear and the fade really happens
    // only in that quarter (an easing on the whole animation pulled the fade to the first third)
    const grow = p.animate(open ? [{ ...start, easing: ZOOM_EASE }, { opacity: 1, offset: 0.25 }, end] : [{ ...end, easing: ZOOM_EASE }, { opacity: 1, offset: 0.75 }, start], opts);
    const dim = b.animate(open ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], opts);
    let done = false;
    grow.onfinish = () => {
      done = true;
      if (open) { grow.cancel(); dim.cancel(); document.dispatchEvent(new Event(ZOOM_SETTLED)); return; }
      // a kept window hides before its animation lets go of the shrunk look, so it never flashes back full size
      if (root.current) root.current.style.visibility = 'hidden';
      grow.cancel();
      dim.cancel();
      setMounted(false);
    };
    // a reopen while it shrinks stops the old animation; the new one starts from the card again
    return () => { if (!done) { grow.cancel(); dim.cancel(); } };
  }, [open, mounted]);
  // a modal window holds the focus: it moves to ✕ when the window opens, Tab and Shift+Tab go round inside it
  // (trapIndex), and on close it goes back to what opened the window (the ⤢ or the columns button). The window is drawn
  // a moment after `open` (mounted), so the focus moves on that draw
  const closeButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  // `focusOn`: a selector of a search field inside the window, where the focus goes instead of ✕ when a mouse or a trackpad
  // is in use (finePointer; a phone keeps ✕, so no keyboard pops up); the ring stays off until Tab (trackKeys)
  // opened with a pointer the focus moves without its ring, on ✕ and back on what opened the window (app/focus.ts trackKeys)
  useEffect(() => {
    if (open) {
      const active = document.activeElement;
      if (active instanceof HTMLElement && !panel.current?.contains(active)) opener.current = active;
      openingFocus(panel.current, focusOn, finePointer(), closeButton.current)?.focus({ preventScroll: true });
      return;
    }
    const back = opener.current;
    opener.current = null;
    if (back?.isConnected) back.focus({ preventScroll: true });
  }, [open, mounted]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      // a window opened over another one (the Guide over the columns window) takes the keys alone: Esc closes only it,
      // Tab goes round only in it
      if (!onTop(root.current)) return;
      if (e.key === 'Escape') onClose();
      else if (e.key === 'Tab' && panel.current) {
        const list = focusables(panel.current);
        const to = trapIndex(list.length, list.indexOf(document.activeElement as HTMLElement), e.shiftKey);
        if (to !== null) { e.preventDefault(); list[to]!.focus(); }
      }
    };
    window.addEventListener('keydown', onKey);
    // Esc inside a frame of the window (the Stocks page of Fundamentals) closes it too; Tab stays the frame's own
    const fromFrames = panel.current ? frameKeys(panel.current, (e) => { if (e.key === 'Escape') onClose(); }) : () => undefined;
    return () => { window.removeEventListener('keydown', onKey); fromFrames(); };
  }, [open, onClose, mounted]); // mounted: the window is drawn a moment after `open`, its frames with it
  const parked = !mounted && !!keep && opened;
  if (!mounted && !parked) return null;
  // drawn into <body>, not inside the card: a card in the packed columns with its own view-transition layer would let
  // the next card paint over the window (owner 2026-11-24 found it)
  return createPortal((
    <div ref={root} className={`fixed inset-0 ${Z.zoom} flex items-center justify-center p-4 lg:p-6`} role="dialog" aria-modal="true" aria-label={title} data-chart-zoom
      style={parked ? { visibility: 'hidden' } : undefined} inert={parked} aria-hidden={parked || undefined} data-parked={parked ? 'on' : undefined} data-zoom-shut={open ? undefined : ''}>
      <div ref={back} className="absolute inset-0 bg-slate-950/60" onClick={onClose} />
      <div ref={panel} className={`card relative flex max-h-full w-full h-full flex-col gap-3 overflow-hidden`} style={{ transformOrigin: 'top left' }}>
        {/* the tools sit on the right next to ✕, as on the card next to ⤢ (owner 2026-11-24: "move all buttons to the right") */}
        <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${flow ? FLOW_HEAD : ''}`}
          style={flow ? ({ '--zoom-side': `${side}px` } as React.CSSProperties) : undefined} data-zoom-head>
          {flow ? (
            <span className={FLOW_TITLE} data-zoom-title>
              <h2 className="flex-none text-lg font-semibold" style={{ color: 'var(--brand)' }}>{heading ?? title}</h2>
              {sub && <span className={`min-w-0 flex-1 truncate ${ZOOM_SUB} sm:flex-initial`} title={sub} data-zoom-sub>{sub}</span>}
            </span>
          ) : <h2 className="text-lg font-semibold" style={{ color: 'var(--brand)' }}>{heading ?? title}</h2>}
          {/* the tools sit in the middle of a `flow` head, else at the right next to ✕. A phone (owner 2026-11-27): ✕ stays
              on the title's line, at its right end, and the chips go to the next line; from sm up they sit before ✕ on one
              line. `order` places them, the Tab order stays tools then ✕ */}
          {tools && <span className={`${TOOLS} ${flow ? FLOW_TOOLS : CARD_TOOLS}`} data-zoom-tools>{tools}</span>}
          {flow && end ? (
            <span className="order-2 !ml-auto flex min-w-0 items-center gap-2 sm:order-3" data-zoom-end>
              {end}
              <button ref={closeButton} type="button" className={CORNER_BUTTON} title={t('Close')} aria-label={t('Close')} onClick={onClose}><CloseIcon /></button>
            </span>
          ) : (
            <button ref={closeButton} type="button" className={`${CORNER_BUTTON} order-2 !ml-auto ${!tools ? '' : flow ? 'sm:order-3' : 'sm:order-3 sm:!-ml-1'}`} title={t('Close')} aria-label={t('Close')} onClick={onClose}><CloseIcon /></button>
          )}
        </div>
        {/* the body's own bars are hidden and drawn in the window's gutters like every table's (ui/GutterScrollbars.tsx) */}
        <GutterScrollbars box={body} frame={panel} />
        <div ref={body} className="scrollbar-hidden flex min-h-0 flex-1 flex-col gap-3 overflow-auto" data-zoom-body>{children}</div>
      </div>
    </div>
  ), document.body);
}
