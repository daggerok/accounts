/// <reference lib="esnext" />
import { useCallback, useEffect, useRef, useState } from 'react';
import { foldsAgain, pageFlows, squashed } from '../app/squash';
import { useLowScreen } from './useLowScreen';

/** what folds is clipped while it is folded and while it grows back (350 ms), never when it is open: popups and focus rings hang out of it */
export function useFoldClip(flat: boolean): boolean {
  const [clip, setClip] = useState(flat);
  useEffect(() => {
    if (flat) { setClip(true); return undefined; }
    const timer = setTimeout(() => setClip(false), 380);
    return () => clearTimeout(timer);
  }, [flat]);
  return clip;
}

/**
 * A phone on Positions (owner 2026-11-27, after Fidelity's own app): once the rows are scrolled the navbar folds away
 * and the tabs panel is squashed into one line cut in pieces (ui/TabLine.tsx), so the table has the screen; the lit
 * piece is the open page. A tap on the other piece opens Summary, a tap on the lit one (or the rows back at their
 * top) brings everything back. Summary has no fold: its whole page scrolls (`flow`). Moved out of App (review RE5).
 * A phone held sideways (`low`) starts folded on every page, and the line stays over the tabs panel while it is open: a tap
 * on the lit piece opens and folds, a scroll down folds too (app/squash.ts squashed).
 */
export function usePhoneFold(phone: boolean, open: string | null, viewKind: string, showSettings: boolean, showScreens: boolean, have: boolean) {
  const [asked, setAsked] = useState(false);
  const [held, setHeld] = useState(false);
  const onAsk = useCallback((ask: 'squash' | 'open') => { setAsked(ask === 'squash'); if (ask === 'squash') setHeld(false); }, []);
  // another page starts open
  useEffect(() => { setAsked(false); setHeld(false); }, [open, viewKind]);
  const low = useLowScreen();
  const lined = low && have && open !== null;
  const flat = squashed({ phone, low, page: lined, settings: showSettings, asked, held });
  // the 🔍 panel hangs under the tabs: on a low screen the navbar alone gives it its room, or it would show no line of its list
  const navFlat = flat || (low && showScreens && !showSettings);
  // a turned phone starts from the state of its new side; the rows keep their place, so what they asked stays
  useEffect(() => { setHeld(false); }, [low]);
  // every page folds again on a scroll down of the page or of a table on it (a scroll inside a panel or a window is not one);
  // not under the 🔍 panel, which would go with the tabs
  useEffect(() => {
    if (!low || !held || showScreens) return undefined;
    const highest = new WeakMap<Element, number>();
    const moved = (e: Event) => {
      const el = e.target;
      if (!(el instanceof HTMLElement) || !el.matches('[data-scroll], [data-scroll] main *') || el.closest('[role="dialog"]')) return;
      const from = Math.min(highest.get(el) ?? el.scrollTop, el.scrollTop);
      highest.set(el, from);
      if (foldsAgain(el.scrollTop, from)) setHeld(false);
    };
    document.addEventListener('scroll', moved, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', moved, { capture: true });
  }, [low, held, showScreens]);
  // The phone's Summary (owner 2026-11-27): the whole page scrolls there, so the navbar and the tabs panel go up with the
  // cards, and the line of the pages lies over the top once the tabs panel has gone under it (app/squash.ts pageFlows)
  const flow = pageFlows(phone, open, have);
  const pageBox = useRef<HTMLDivElement>(null);
  const tabsBox = useRef<HTMLDivElement>(null);
  const [past, setPast] = useState(false);
  useEffect(() => {
    const el = tabsBox.current;
    if (!flow || !el || typeof IntersectionObserver === 'undefined') { setPast(false); return undefined; }
    // the line's strip is 30 px tall: the tabs panel is "gone" when its bottom is above the strip's bottom
    const io = new IntersectionObserver((seen) => setPast(!seen[seen.length - 1]!.isIntersecting), { root: pageBox.current, rootMargin: '-30px 0px 0px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [flow]);
  const clip = useFoldClip(navFlat);
  return { flat, navFlat, low, lined: flat || lined, flow, past, clip, pageBox, tabsBox, setHeld, onAsk };
}
