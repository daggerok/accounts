/// <reference lib="esnext" />
import { useEffect, useRef } from 'react';
import { TV_SCRIPT, tvConfig, type TvInterval } from '../app/tv-chart';

// TradingView's chart widget (app/tv-chart.ts): their script reads its settings from its own text and draws an iframe
// next to itself; a new interval, theme or language draws it again from scratch. Loaded only while it is on screen
export function TvChart({ ticker, interval, dark, language, className }: { ticker: string; interval: TvInterval; dark: boolean; language: 'en' | 'ru'; className: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const widget = document.createElement('div');
    widget.className = 'tradingview-widget-container__widget';
    widget.style.height = '100%';
    widget.style.width = '100%';
    const script = document.createElement('script');
    script.src = TV_SCRIPT;
    script.async = true;
    script.type = 'text/javascript';
    script.textContent = JSON.stringify(tvConfig(ticker, interval, dark, language));
    el.replaceChildren(widget, script);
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
    return () => { window.removeEventListener('blur', back); el.replaceChildren(); };
  }, [ticker, interval, dark, language]);
  // their script sets its container to 100% of the parent, so the size lives on a box around it
  return <div className={className} data-tv-chart={`${ticker}|${interval}`}><div ref={box} className="tradingview-widget-container h-full w-full" /></div>;
}
