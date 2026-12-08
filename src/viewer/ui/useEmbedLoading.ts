/// <reference lib="esnext" />
import { useEffect, useReducer, useRef } from 'react';
import { FRAME_FALLBACK_MS, FRAME_START, nextFrameLoad, readEmbedState, type FrameState } from '../app/frame-loading';

/**
 * How the Stocks ticker page in `frame` loads (app/frame-loading.ts): its `stocks-embed` messages for `ticker`, taken
 * only from `origin` and from that frame's own window; a new `src` starts over. `onLoad` goes on the iframe: a page that
 * has said nothing FRAME_FALLBACK_MS after its load (a Stocks build from before the message) loses the spinner
 */
export function useEmbedLoading(frame: React.RefObject<HTMLIFrameElement | null>, src: string, ticker: string, origin: string, on: boolean): { state: FrameState; onLoad: () => void } {
  const [load, dispatch] = useReducer(nextFrameLoad, FRAME_START);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    dispatch({ kind: 'reset' });
    if (!on) return undefined;
    const hear = (e: MessageEvent): void => {
      const own = frame.current?.contentWindow;
      if (!own || e.source !== own) return;
      const state = readEmbedState(e.data, e.origin, ticker, origin);
      if (state) dispatch({ kind: 'message', state });
    };
    window.addEventListener('message', hear);
    return () => { window.removeEventListener('message', hear); clearTimeout(timer.current); };
  }, [src, ticker, origin, on]);
  const onLoad = (): void => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => dispatch({ kind: 'fallback' }), FRAME_FALLBACK_MS);
  };
  return { state: load.state, onLoad };
}
