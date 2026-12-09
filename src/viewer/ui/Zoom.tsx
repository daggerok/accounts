import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { trapIndex } from '../app/focus';
import { t } from '../app/i18n';
import { frameKeys } from './frameKeys';
import { CORNER_BUTTON, CloseIcon } from './icons';
import { Z } from './layers';

// A card or a chart drawn big on top of the page (owner 2026-11-23: maximize and minimize for every plate where it makes
// sense; ✕, a click anywhere outside or Esc puts it back). Zoom in and out (owner 2026-11-24: "I want to see some
// animations"): the window grows out of the card it came from and shrinks back into it, the page dims under it; with
// reduced motion asked by the system it simply appears. `tools` sit next to the title, like on the card
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const MS = 280;
// wide = the full screen view (owner 2026-12-05: "fix should make it full screen view"): the whole window but the gutter,
// so a chart in it can take all the height (ui/BalanceChart.tsx); narrow and text stay a window of their own size
const WIDTH = { wide: 'h-full', narrow: 'max-w-4xl', text: 'max-w-3xl' } as const;
// the full screen view never scrolls as a whole (owner 2026-12-08: "same for positions and other zoomed cards", "use as
// much as possible on our screens"): its head stays, the body under it takes every pixel down to the bottom padding and
// scrolls itself; a chart, a frame or a table box in it takes that room with `min-h-0 flex-1` (pattern zoom-window)
const SCROLL = { wide: 'overflow-hidden', narrow: 'overflow-auto', text: 'overflow-auto' } as const;
// the tools of a `flow` head: on a phone their own full line under the title, ending at the right edge; from sm up right
// after the title and `sub`, taking the rest of the line up to ✕, never narrower than their content, so the name gives
// way with its ellipsis and the tools never run under ✕ (their shorter looks keep the name at least app/head-fit NAME_LEAST)
const FLOW_TOOLS = 'order-3 w-full min-w-0 sm:order-2 sm:w-auto sm:min-w-max sm:flex-1 sm:flex-nowrap sm:justify-start';
/** the look of the smaller line after a window's title (`sub`), also for measuring it in an invisible copy */
export const ZOOM_SUB = 'text-sm text-slate-500 dark:text-slate-400';

// what Tab can reach inside the window: no disabled controls, no tabindex -1 (the ‹ › of a strip), nothing inert or hidden
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]';
const focusables = (root: HTMLElement): HTMLElement[] =>
  Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.tabIndex >= 0 && !el.closest('[inert]') && el.getClientRects().length > 0);

// `size`: wide for charts and tables (the default); narrow for a window of controls (the positions columns); text for a
// text to read (the Guide, pattern in-app-guide): narrower still, and its body scrolls under a head that stays in view
// `heading`: what the title line shows when it is more than the words of `title` (a link); `flow` (the Fundamentals window,
// owner 2026-12-08: "we want to have "CBOE ↗", then "Cboe Global Markets, Inc.", then in a middle "Chart | Fundamentals"
// options ... and then [✕] to the very right end"): from sm up ONE line that never wraps, the title, `sub` (a smaller
// line after it, cut with an ellipsis, the whole of it in the tooltip), the tools right after them and ✕ at the far end;
// on a phone (the phone head rule) the title, `sub` and ✕ on the first line, the tools under it ending at the right edge
// `keep`: closed, the window stays drawn but hidden (visibility, the same size, no events), so what lives in its frames
// keeps its state for the next open (the TradingView charts' zoom and position, owner 2026-12-03: "next time I open (if not
// pressed on ↻) the config for these charts should stay the same as it was before I closed"); a frame cannot be moved or
// read, only kept
export function Zoom({ open, title, onClose, children, tools, origin, size = 'wide', heading, flow, sub, keep }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode; tools?: React.ReactNode; origin?: React.RefObject<HTMLElement | null>; size?: 'wide' | 'narrow' | 'text'; heading?: React.ReactNode; flow?: boolean; sub?: string; keep?: boolean }) {
  const [mounted, setMounted] = useState(open);
  // opened at least once: before that nothing is drawn, a kept window loads its frames only when first opened
  const [opened, setOpened] = useState(open);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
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
    const opts: KeyframeAnimationOptions = { duration: reduced ? 0 : MS, easing: 'linear', fill: 'both' };
    const end: Keyframe = { transform: 'none', opacity: 1 };
    // the window stays solid while it moves and only fades in the quarter next to the card (owner 2026-11-24: it was too
    // transparent while shrinking on Esc); opacity has its own keyframe at 25% or 75%, the transform runs straight through
    // the easing sits on the first keyframe, so it shapes the move while the time runs linear and the fade really happens
    // only in that quarter (an easing on the whole animation pulled the fade to the first third)
    const grow = p.animate(open ? [{ ...start, easing: EASE }, { opacity: 1, offset: 0.25 }, end] : [{ ...end, easing: EASE }, { opacity: 1, offset: 0.75 }, start], opts);
    const dim = b.animate(open ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], opts);
    let done = false;
    grow.onfinish = () => {
      done = true;
      if (open) { grow.cancel(); dim.cancel(); return; }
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
  // opened with a pointer the focus moves without its ring, on ✕ and back on what opened the window (app/focus.ts trackKeys)
  useEffect(() => {
    if (open) {
      const active = document.activeElement;
      if (active instanceof HTMLElement && !panel.current?.contains(active)) opener.current = active;
      closeButton.current?.focus({ preventScroll: true });
      return;
    }
    const back = opener.current;
    opener.current = null;
    if (back?.isConnected) back.focus({ preventScroll: true });
  }, [open, mounted]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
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
      style={parked ? { visibility: 'hidden' } : undefined} inert={parked} aria-hidden={parked || undefined} data-parked={parked ? 'on' : undefined}>
      <div ref={back} className="absolute inset-0 bg-slate-950/60" onClick={onClose} />
      <div ref={panel} className={`card relative flex max-h-full w-full ${WIDTH[size]} flex-col gap-3 ${SCROLL[size]}`} style={{ transformOrigin: 'top left' }}>
        {/* the tools sit on the right next to ✕, as on the card next to ⤢ (owner 2026-11-24: "move all buttons to the right") */}
        {/* a text to read scrolls under its head: the title, the tools (the Guide's search) and ✕ stay in view; the head
            reaches over the card's padding (1.25rem 1.5rem, index.css .card) so the text passes under it, not beside it */}
        <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${flow ? 'sm:flex-nowrap' : ''} ${size === 'text' ? 'sticky -top-5 z-10 -mx-6 -mt-5 border-b border-slate-200 bg-[var(--card-bg)] px-6 pb-3 pt-5 dark:border-slate-700' : ''}`} data-zoom-head>
          <h2 className={`text-lg font-semibold ${flow ? 'flex-none' : ''}`} style={{ color: 'var(--brand)' }}>{heading ?? title}</h2>
          {flow && sub && <span className={`min-w-0 flex-1 truncate ${ZOOM_SUB} sm:max-w-[16rem] sm:flex-initial lg:max-w-[24rem]`} title={sub} data-zoom-sub>{sub}</span>}
          {/* a phone (owner 2026-11-27): ✕ stays on the title's line, at its right end, and the chips go to the next line;
              from sm up they sit before ✕ on one line. `order` places them, the Tab order stays tools then ✕ */}
          {tools && <span className={`-my-1 flex flex-wrap items-center justify-end gap-2 ${flow ? FLOW_TOOLS : 'order-3 w-full sm:order-2 sm:ml-auto sm:w-auto'}`} data-zoom-tools>{tools}</span>}
          <button ref={closeButton} type="button" className={`${CORNER_BUTTON} ${!tools ? 'order-2 !ml-auto' : 'order-2 !ml-auto sm:order-3 sm:!-ml-1'}`} title={t('Close')} aria-label={t('Close')} onClick={onClose}><CloseIcon /></button>
        </div>
        {size === 'wide' ? <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto" data-zoom-body>{children}</div> : children}
      </div>
    </div>
  ), document.body);
}
