/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { FrameState } from '../app/frame-loading';
import { brandColor, hideUntilLoaded, tvCard, tvConfig, tvFrameUrl, type TvInterval } from '../app/tv-chart';
import { FrameLoading } from './FrameLoading';

// TradingView's chart widget (app/tv-chart.ts): a frame of s.tradingview.com whose address we build (`tvFrameUrl`, no
// tv.js on the page since 2026-12-08, architect review SEC1); a new interval, theme or language draws it again from
// scratch. Loaded only while it is on screen. `loading` and `failed`: the words of the overlay over the box until the
// chart's candles are drawn (ui/FrameLoading.tsx, owner 2026-12-08: "it would be nice to show a spinner", then "as data was
// loaded spinners can be replaced with charts (if its 3 charts then 3 spinners)", app/tv-chart.ts hideUntilLoaded); without
// them nothing is drawn over the box. `failed` stays for a frame that could not be made. `onShown` follows the same moment,
// `onLoading` the start of every draw (the first, ↺, a new theme), so the box can hide what waits for the chart
export function TvChart({ ticker, interval, dark, language, className, loading, failed, onShown, onLoading }: { ticker: string; interval: TvInterval; dark: boolean; language: 'en' | 'ru'; className: string; loading?: string; failed?: string; onShown?: () => void; onLoading?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<FrameState>('loading');
  // told once per draw when the chart leaves loading (ready or error), and when a draw starts; in refs so a new function
  // never draws it again. Before the paint, so what waits for the chart is never seen for a frame over an empty box
  const shownRef = useRef(onShown);
  shownRef.current = onShown;
  const loadingRef = useRef(onLoading);
  loadingRef.current = onLoading;
  const told = useRef(false);
  useLayoutEffect(() => {
    if (state === 'loading') { told.current = false; loadingRef.current?.(); } else if (!told.current) { told.current = true; shownRef.current?.(); }
  }, [state]);
  // the palette accent paints the rising candles; read on every draw, a new palette or theme draws the chart again
  const brand = brandColor(undefined, dark);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    let gone = false;
    el.replaceChildren();
    setState('loading');
    const stop = hideUntilLoaded(el, undefined, () => { if (!gone) setState('ready'); });
    try {
      // the attributes tv.js gave its frame
      const frame = document.createElement('iframe');
      frame.title = t('TradingView chart');
      frame.lang = language;
      frame.style.cssText = 'width: 100%; height: 100%; margin: 0; padding: 0; border: 0;';
      frame.setAttribute('frameBorder', '0');
      frame.setAttribute('allowTransparency', 'true');
      frame.setAttribute('scrolling', 'no');
      frame.setAttribute('allowfullscreen', 'true');
      frame.id = `${el.id}-frame`;
      frame.src = tvFrameUrl(tvConfig(ticker, interval, dark, language, el.id, brand), frame.id);
      el.appendChild(frame);
    } catch {
      setState('error');
    }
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
