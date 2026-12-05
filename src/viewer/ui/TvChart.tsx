/// <reference lib="esnext" />
import { useEffect, useId, useRef } from 'react';
import { brandColor, hideUntilLoaded, loadTv, tvCard, tvConfig, type TvInterval } from '../app/tv-chart';

// TradingView's chart widget (app/tv-chart.ts): tv.js, loaded once, draws an iframe into a box of ours by its id; a new
// interval, theme or language draws it again from scratch. Loaded only while it is on screen
export function TvChart({ ticker, interval, dark, language, className }: { ticker: string; interval: TvInterval; dark: boolean; language: 'en' | 'ru'; className: string }) {
  const box = useRef<HTMLDivElement>(null);
  // the palette accent paints the rising candles; read on every draw, a new palette or theme draws the chart again
  const brand = brandColor(undefined, dark);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    let gone = false;
    el.replaceChildren();
    const stop = hideUntilLoaded(el);
    void loadTv().then((tv) => { if (!gone && el.isConnected) new tv.widget(tvConfig(ticker, interval, dark, language, el.id, brand)); }).catch(() => undefined);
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
  return <div className={className} style={{ backgroundColor: tvCard(dark), colorScheme: dark ? 'dark' : 'light' }} data-tv-chart={`${ticker}|${interval}`}><div ref={box} id={id} className="h-full w-full" /></div>;
}
