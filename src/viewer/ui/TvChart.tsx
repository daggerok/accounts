/// <reference lib="esnext" />
import { useEffect, useId, useRef, useState } from 'react';
import type { FrameState } from '../app/frame-loading';
import { brandColor, hideUntilLoaded, loadTv, tvCard, tvConfig, type TvInterval } from '../app/tv-chart';
import { FrameLoading } from './FrameLoading';

// TradingView's chart widget (app/tv-chart.ts): tv.js, loaded once, draws an iframe into a box of ours by its id; a new
// interval, theme or language draws it again from scratch. Loaded only while it is on screen. `loading` and `failed`: the
// words of the overlay over the box until the chart's frame shows (ui/FrameLoading.tsx, owner 2026-12-08: "it would be
// nice to show a spinner"), or when tv.js could not load; without them nothing is drawn over the box
export function TvChart({ ticker, interval, dark, language, className, loading, failed }: { ticker: string; interval: TvInterval; dark: boolean; language: 'en' | 'ru'; className: string; loading?: string; failed?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<FrameState>('loading');
  // the palette accent paints the rising candles; read on every draw, a new palette or theme draws the chart again
  const brand = brandColor(undefined, dark);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    let gone = false;
    el.replaceChildren();
    setState('loading');
    const stop = hideUntilLoaded(el, undefined, () => { if (!gone) setState('ready'); });
    void loadTv().then((tv) => { if (!gone && el.isConnected) new tv.widget(tvConfig(ticker, interval, dark, language, el.id, brand)); }).catch(() => { if (!gone) setState('error'); });
    // a click on the chart moves the focus into TradingView's frame, another site's, whose keys never reach the window, so
    // Esc did nothing (owner 2026-12-03: "why esc doesnt work here?"): the focus comes straight back to the page; the mouse
    // still drags and zooms the chart, its own keyboard shortcuts are the price
    const back = (): void => {
      setTimeout(() => {
        const active = document.activeElement;
        if (active instanceof HTMLIFrameElement && el.contains(active)) { active.blur(); window.focus(); }
      }, 0);
    };
    window.addEventListener('blur', back);
    return () => { gone = true; stop(); window.removeEventListener('blur', back); el.replaceChildren(); };
  }, [ticker, interval, dark, language, brand]);
  // the widget fills the box it is given (autosize), the size lives on a box around it
  const id = `tv-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  // the card colour and the theme's colour scheme from the first paint, so no white shows while the chart loads
  return (
    <div className={`relative ${className}`} style={{ backgroundColor: tvCard(dark), colorScheme: dark ? 'dark' : 'light' }} data-tv-chart={`${ticker}|${interval}`}>
      <div ref={box} id={id} className="h-full w-full" />
      {loading && <FrameLoading state={state} text={state === 'error' ? failed ?? loading : loading} />}
    </div>
  );
}
