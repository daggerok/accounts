/// <reference lib="esnext" />
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { clickCloses, itemDots, type Notice, NOTICE_OK_MS, noticeAccent } from '../../shared/notice';
import { closeNotice, notices } from '../app/data';
import { moved } from '../app/flip';
import { t } from '../app/i18n';
import { noticeOrder, sameSpot, topNoticeSpot, type TopSpot } from '../app/notice-corner';
import { CORNER_BUTTON, CloseIcon } from './icons';
import { NoticeDot, NoticeSiteLabel, useNoticeLines } from './NoticeParts';
import { usePref, useStore } from './useStore';
import { Z } from './layers';

// The popups of 🔔 (shared/notice.ts; owner 2026-11-25: "success color - our theme, red color - error"): a success closes
// by itself, an error stays until ✕. Where and how (owner 2026-11-25: "toast should appears on top right", "it should
// fade in / fade out and has form like our navbar on the right", then "put the popup over the right end of the
// navbar"): it lies over the right end of the navbar, in the navbar's shape (its corner, border, padding and height),
// about as wide as the navbar's buttons, and covers them until it goes or ✕ is pressed; it fades in when it comes and
// out before it goes (index.css .notice, none with reduced motion). App places the list inside the navbar's box; the
// list itself is drawn into the body as a fixed box over every ⤢ window, measured from that box (review UX1).
// Colours (owner 2026-11-25: "popups also should be in agreement with our colored theme"): the navbar's own surface in
// the light or the dark theme, the border, the dot and the ✕ hover in the palette's accent for a success (--brand-ring,
// --brand-strong) and in the loss red for an error. Words (owner: "they should support i18n"): a notice of the script
// carries its sentences as keys (shared/notice-words.ts), said here in the app's language
// as long as the way out in index.css (.notice.out): the popup leaves the list when it has faded
export const NOTICE_FADE_MS = 300;

// `leaving`: the popup fades out first, then leaves the list; the list (Notices) keeps that, so one Esc can send every
// popup away and knows whether any is still there to take the key
// One padding on every side of a popup, and its ✕ as far from the top border as from the right one (owner 2026-12-08:
// "make sure that spacings from X to top and from x to right borders are the same", "text ... top / bottom is small"):
// the corner button of the ⤢ windows with its hit area pulled out evenly, so the icon's box sits on the padding's
// corner (16 px from the top and from the right; the cross is drawn in the middle of the box)
const NOTICE_CLOSE = CORNER_BUTTON.replace('-mr-[5px]', '-mr-1');

function Popup({ n, leaving, onLeave }: { n: Notice; leaving: boolean; onLeave: () => void }) {
  // The pointer over a popup, or the keyboard focus on its ✕, holds it (owner 2026-11-25: "pause on hover too"): a
  // success does not close by itself meanwhile, and gets its whole time again when the pointer leaves
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (n.level !== 'ok' || held || leaving) return undefined;
    const id = setTimeout(onLeave, NOTICE_OK_MS);
    return () => clearTimeout(id);
  }, [n, held, leaving, onLeave]);
  useEffect(() => {
    if (!leaving) return undefined;
    const id = setTimeout(() => closeNotice(n), NOTICE_FADE_MS);
    return () => clearTimeout(id);
  }, [leaving, n]);
  // a click anywhere else on the page closes it once it has been shown for 2 s (shared/notice.ts clickCloses), a success
  // and an error alike; it goes the same way as by ✕, with the fade
  const box = useRef<HTMLDivElement>(null);
  const shownAt = useRef(Date.now());
  useEffect(() => {
    const onDown = (e: Event) => { if (clickCloses(!!box.current && e.target instanceof Node && box.current.contains(e.target), Date.now() - shownAt.current)) onLeave(); };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [onLeave]);
  const say = useNoticeLines();
  const error = n.level === 'error';
  const accent = noticeAccent(n.level);
  // one item a line (owner 2026-11-25: "toast should contain 1 line per item"): the operation first, in bold (owner: "make
  // operation in bold"), the numbers or the error details under it
  const rows = say(n.words, n);
  const dots = itemDots(rows.length);
  return (
    // see-through, what is behind it blurred (owner 2026-12-06: "a little bit transparent and what we see in bg must be
    // blured"; 2026-12-07: "still not really transparent and blured"): the shared .glass surface of every popup
    <div ref={box} role={error ? 'alert' : 'status'} data-notice={n.level} data-leaving={leaving || undefined} data-held={held || undefined}
      onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
      className={`notice pointer-events-auto flex w-fit max-w-full items-start gap-3 glass rounded-2xl border p-4 text-sm text-slate-800 shadow-lg dark:text-slate-100 ${leaving ? 'out' : ''}`}
      style={{ borderColor: accent }}>
      <span className="flex min-w-0 flex-1 flex-col break-words" data-notice-lines>
        {/* only the title is bright, the data under it a step quieter (owner 2026-11-26: "bright color only for title, for
            data it can be a little bit less bright"): slate-900 or white for the first line, slate-600 or slate-300 for the
            rest (7.5:1 and 12:1 on the popup's surface); a notice of one plain line is all title */}
        {/* whom it is about, above the title (owner 2026-11-30: "make sure that when we see any notifications we know
            what they are related to Fidelity or ADP"); the viewer's own notices name no site */}
        {n.site && <NoticeSiteLabel site={n.site} level={n.level} />}
        {/* no dot before the title (owner 2026-12-08: "I dont want see this dot"); two or more items under it get one each,
            indented under the title (shared/notice.ts itemDots) */}
        {rows.map((row, i) => (i === 0
          ? <span key={i} className={`text-slate-900 dark:text-white ${n.words ? 'font-bold' : ''}`}>{row}</span>
          : dots
            ? <span key={i} className="flex items-start gap-2 pl-2 text-slate-600 dark:text-slate-300" data-notice-item><NoticeDot level={n.level} /><span className="min-w-0">{row}</span></span>
            : <span key={i} className="text-slate-600 dark:text-slate-300">{row}</span>))}
      </span>
      {/* the same ✕ as the ⤢ windows: the line icon and the corner button of ui/icons.tsx (owner 2026-11-25) */}
      <button type="button" className={NOTICE_CLOSE} title={t('Close')} aria-label={t('Close')} onClick={onLeave}><CloseIcon /></button>
    </div>
  );
}

const keyOf = (n: Notice): string => `${n.at}:${n.text}`;

export function Notices() {
  const list = useStore(notices);
  const at = usePref('noticesAt');
  // the popups on their way out, by key
  const [gone, setGone] = useState<readonly string[]>([]);
  const leave = useCallback((key: string) => setGone((g) => (g.indexOf(key) >= 0 ? g : g.concat(key))), []);
  // keys of popups that left the list are forgotten
  useEffect(() => { setGone((g) => { const kept = g.filter((k) => list.some((n) => keyOf(n) === k)); return kept.length === g.length ? g : kept; }); }, [list]);
  // Esc closes every popup, at any moment after it appeared (owner 2026-11-25: "or click esc after it appears"), and
  // the popups take the key first: with a ⤢ window open the first Esc sends the popups away and only the next one
  // closes the window (owner: "toast disabled first, next esc closes zoomed modal"). So the key is caught on its way
  // down, before the window's own listener, and stopped there; with no popup left to close it passes untouched
  const live = useRef<string[]>([]);
  live.current = list.map(keyOf).filter((k) => gone.indexOf(k) < 0);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !live.current.length) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      live.current.forEach(leave);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [leave]);
  // A popup that changes its place slides there (owner 2026-11-25: "add animation when previous toast moves down"): the
  // earlier ones glide down when a new one comes on top, and up when one above them leaves. Each slot's top is kept
  // from draw to draw; after a draw the moved ones start shifted back to their old place and play to the new one
  // (app/flip.ts), none with reduced motion
  const slots = useRef(new Map<string, HTMLElement>());
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const now = new Map<string, number>();
    slots.current.forEach((el, key) => now.set(key, el.getBoundingClientRect().top));
    const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!still) moved(tops.current, now).forEach(({ key, from }) => {
      const el = slots.current.get(key);
      if (el && typeof el.animate === 'function') el.animate([{ transform: `translateY(${from}px)` }, { transform: 'none' }], { duration: NOTICE_FADE_MS, easing: 'ease-out' });
    });
    tops.current = now;
  }, [list]);
  const slot = useCallback((key: string, el: HTMLElement | null) => { if (el) slots.current.set(key, el); else slots.current.delete(key); }, []);
  const bottom = at === 'bottom-right' || at === 'bottom-left';
  const left = at === 'top-left' || at === 'bottom-left';
  // The top popups lie over that end of the navbar, but as a fixed box in the body (review UX1, 2026-12-08): inside the
  // navbar's box they were painted under an open ⤢ window (portaled later, same z) and, on a phone, scrolled away with
  // the Summary or were clipped and inert in the folded navbar of Positions, while still taking the first Esc. So the
  // spot is measured from the navbar's box (the parent of the anchor below) on every scroll, resize, slide and move of
  // the script update message, and never goes above the page gutter (app/notice-corner.ts topNoticeSpot)
  const anchor = useRef<HTMLSpanElement>(null);
  const [spot, setSpot] = useState<TopSpot | null>(null);
  const shown = list.length > 0;
  useLayoutEffect(() => {
    const nav = anchor.current?.parentElement;
    if (bottom || !shown || !nav) return undefined;
    let frame = 0;
    const place = () => {
      frame = 0;
      const wide = typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 1024px)').matches;
      const offset = parseFloat(nav.style.getPropertyValue('--notices-top')) || 0;
      const next = topNoticeSpot(nav.getBoundingClientRect(), window.innerWidth, offset, wide ? 24 : 16, at);
      setSpot((s) => (sameSpot(s, next) ? s : next));
    };
    const later = () => { if (!frame) frame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(place) : (place(), 0); };
    place();
    window.addEventListener('scroll', later, true);
    window.addEventListener('resize', later);
    document.addEventListener('transitionend', later);
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(later) : null;
    ro?.observe(nav);
    const mo = new MutationObserver(later);
    mo.observe(nav, { attributes: true, attributeFilter: ['style'] });
    return () => {
      if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
      window.removeEventListener('scroll', later, true);
      window.removeEventListener('resize', later);
      document.removeEventListener('transitionend', later);
      ro?.disconnect();
      mo.disconnect();
    };
  }, [bottom, shown, at]);
  if (!shown) return null;
  // the corner chosen in ⚙️ Settings (app/notice-corner.ts): at the top over that end of the navbar, at the bottom in the
  // window's corner one gutter from its edges, over the footer; above the ⤢ windows (z 50) and the Settings panel (45)
  // the stack's width is only the most a popup may take: each popup is as wide as its lines, pushed to the corner's side
  // (owner 2026-12-08: "lets do not use so large width if this is not gonna be used anyway")
  const topStyle = spot ? { top: spot.top, width: spot.width, ...(left ? { left: spot.side } : { right: spot.side }) } : undefined;
  const stack = (
    <div className={`pointer-events-none fixed ${Z.notice} flex flex-col ${left ? 'items-start' : 'items-end'} gap-2 ${bottom ? `bottom-4 w-[min(26rem,calc(100%-2rem))] lg:bottom-6 ${left ? 'left-4 lg:left-6' : 'right-4 lg:right-6'}` : spot ? '' : `top-4 w-[min(26rem,calc(100%-2rem))] ${left ? 'left-4' : 'right-4'}`}`} style={bottom ? undefined : topStyle} data-notices data-notices-at={at}>
      {/* the newest nearest the corner: a popup that comes while another is still shown takes its place and moves it away
          from the corner (owner 2026-11-25: "next should move down previous toast"); the store keeps them oldest first */}
      {noticeOrder(list, at).map((n) => <NoticeItem key={keyOf(n)} n={n} leaving={gone.indexOf(keyOf(n)) >= 0} leave={leave} slot={slot} />)}
    </div>
  );
  // the anchor stays where App put the list, in the navbar's box, so the box can be measured
  return <><span ref={anchor} hidden data-notices-anchor />{createPortal(stack, document.body)}</>;
}

// one popup with its own stable "leave" (the list's, bound to its key), so its timers do not restart on every draw
function NoticeItem({ n, leaving, leave, slot }: { n: Notice; leaving: boolean; leave: (key: string) => void; slot: (key: string, el: HTMLElement | null) => void }) {
  const key = keyOf(n);
  const onLeave = useCallback(() => leave(key), [leave, key]);
  const ref = useCallback((el: HTMLDivElement | null) => slot(key, el), [slot, key]);
  // the slot is what slides when the stack changes; the popup inside keeps its own fade in and out
  return <div ref={ref} className="max-w-full" data-notice-slot><Popup n={n} leaving={leaving} onLeave={onLeave} /></div>;
}
