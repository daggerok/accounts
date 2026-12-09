/// <reference lib="esnext" />
import { useCallback, useEffect, useState } from 'react';
import { createStore, type Store } from '../../shared/store';
import { hostScroll, readEmbedScroll, samePage, type PageScroll } from '../app/embed-scroll';

/**
 * The scroll of the Stocks ticker page in `frame` (app/embed-scroll.ts): its scroll messages for `ticker`, taken only
 * from `origin` and from that frame's own window, kept in a store (not in React state: one comes per frame while the page
 * scrolls, only the bars draw again); a new `src` or another company inside the frame starts over with null. `scrollTo`
 * asks the page to scroll (sent to `origin` only, never '*'), nothing while no scroll is known or it is there already
 */
export function useEmbedScroll(frame: React.RefObject<HTMLIFrameElement | null>, src: string, ticker: string, origin: string, on: boolean): { page: Store<PageScroll | null>; scrollTo: (top: number) => void } {
  const [page] = useState(() => createStore<PageScroll | null>(null));
  useEffect(() => {
    page.set(null);
    if (!on) return undefined;
    const hear = (e: MessageEvent): void => {
      const own = frame.current?.contentWindow;
      if (!own || e.source !== own) return;
      const r = readEmbedScroll(e.data, e.origin, ticker, origin);
      if (r === null) return;
      page.set((now) => (r === 'away' ? null : samePage(now, r) ? now : r));
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [src, ticker, origin, on]);
  const scrollTo = useCallback((top: number): void => {
    const now = page.get();
    const to = Math.max(0, Math.round(top));
    if (!now || now.top === to) return;
    frame.current?.contentWindow?.postMessage(hostScroll(ticker, to), origin);
  }, [ticker, origin]);
  return { page, scrollTo };
}
