/// <reference lib="esnext" />
import { useCallback, useEffect, useRef, useState } from 'react';
import { pageFlows, squashed } from '../app/squash';

/** what folds is clipped while it is folded and while it grows back (350 ms), never when it is open: popups and focus rings hang out of it */
export function useFoldClip(flat: boolean): boolean {
  const [clip, setClip] = useState(false);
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
 */
export function usePhoneFold(phone: boolean, open: string | null, viewKind: string, showSettings: boolean, have: boolean) {
  const [asked, setAsked] = useState(false);
  const [held, setHeld] = useState(false);
  const onAsk = useCallback((ask: 'squash' | 'open') => { setAsked(ask === 'squash'); if (ask === 'squash') setHeld(false); }, []);
  // another page starts open
  useEffect(() => { setAsked(false); setHeld(false); }, [open, viewKind]);
  const flat = squashed({ phone, settings: showSettings, asked, held });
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
  const clip = useFoldClip(flat);
  return { flat, flow, past, clip, pageBox, tabsBox, setHeld, onAsk };
}
