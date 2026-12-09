/// <reference lib="esnext" />
import { useEffect, useState } from 'react';
import { hostSet, readEmbedSwitches, sameSwitches, type EmbedSwitches, type FundPeriod, type FundView } from '../app/embed-switches';

/**
 * The period and view switches of the SEC sections of the Stocks page in `frame` (app/embed-switches.ts): its switches messages
 * for `ticker`, taken only from `origin` and from that frame's own window; none or another company -> null. A new `src`,
 * `ticker` or `on` starts from null. `set` sends a click to `origin` only (never '*') and changes no state: the page answers
 * with the new one, so nothing is marked before the page confirms
 */
export function useEmbedSwitches(frame: React.RefObject<HTMLIFrameElement | null>, src: string, ticker: string, origin: string, on: boolean): { switches: EmbedSwitches | null; set: (s: { period?: FundPeriod; view?: FundView }) => void } {
  const [switches, setSwitches] = useState<EmbedSwitches | null>(null);
  useEffect(() => {
    setSwitches(null);
    if (!on) return undefined;
    const hear = (e: MessageEvent): void => {
      const own = frame.current?.contentWindow;
      if (!own || e.source !== own) return;
      const r = readEmbedSwitches(e.data, e.origin, ticker, origin);
      if (r === null) return;
      if (r === 'none' || r === 'away') { setSwitches(null); return; }
      setSwitches((now) => (sameSwitches(now, r) ? now : r));
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [src, ticker, origin, on]);
  const set = (s: { period?: FundPeriod; view?: FundView }): void => {
    frame.current?.contentWindow?.postMessage(hostSet(ticker, s), origin);
  };
  return { switches, set };
}
