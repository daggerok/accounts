/// <reference lib="esnext" />
import { useEffect, useRef, useState } from 'react';
import { hostHead, hostTab, readEmbedTabs, sameTabs, type EmbedTabs } from '../app/embed-tabs';

/**
 * The sections of the Stocks ticker page in `frame` (app/embed-tabs.ts): its tabs messages for `ticker`, taken only from
 * `origin` and from that frame's own window; each one not yet hosted is answered "I draw the head", sent to `origin` only
 * (never '*'), with `switches: 'host'` while the head draws the period and view switches (a change of it says the word again, so a
 * resize claims or releases them); a new `src` (theme, language) starts over. `jump` asks the page to scroll to a section and marks it at once
 */
export function useEmbedTabs(frame: React.RefObject<HTMLIFrameElement | null>, src: string, ticker: string, origin: string, on: boolean, switches = false): { tabs: EmbedTabs | null; jump: (id: string) => void } {
  const [tabs, setTabs] = useState<EmbedTabs | null>(null);
  const claim = useRef(switches);
  claim.current = switches;
  useEffect(() => {
    setTabs(null);
    if (!on) return undefined;
    const hear = (e: MessageEvent): void => {
      const own = frame.current?.contentWindow;
      if (!own || e.source !== own) return;
      const r = readEmbedTabs(e.data, e.origin, ticker, origin);
      if (r === null) return;
      if (r === 'away') { setTabs(null); return; }
      setTabs((now) => (sameTabs(now, r) ? now : r));
      if (!r.hosted) own.postMessage(hostHead(ticker, claim.current), origin);
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [src, ticker, origin, on]);
  useEffect(() => {
    if (tabs) frame.current?.contentWindow?.postMessage(hostHead(ticker, switches), origin);
  }, [switches]);
  const jump = (id: string): void => {
    frame.current?.contentWindow?.postMessage(hostTab(ticker, id), origin);
    setTabs((now) => (now ? { ...now, active: id } : now));
  };
  return { tabs, jump };
}
