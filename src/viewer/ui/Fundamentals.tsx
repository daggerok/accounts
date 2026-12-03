/// <reference lib="esnext" />
import { useRef, useState } from 'react';
import type { Position } from '../../shared/model';
import { fundamentalsFrame, fundamentalsLater, fundamentalsTicker, fundamentalsUrl } from '../app/fundamentals';
import { lang, t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { FUND_VIEWS, TV_INTERVALS, tvChartUrl, type TvInterval } from '../app/tv-chart';
import { Pills } from './Pills';
import { TvChart } from './TvChart';
import { useStore } from './useStore';
import { Zoom } from './Zoom';

// The Fundamentals cell of Positions (owner 2026-12-01: just an arrow; an ETF a disabled one until the ETFs hub has a
// ticker page): a stock's arrow opens its Stocks ticker page in a window over Positions, grown out of the arrow like a
// card's ⤢ (app/fundamentals.ts), with a link to the same page in a new tab; the window's frame loads only when opened
export function FundamentalsCell({ p, empty }: { p: Position; empty: React.ReactNode }) {
  if (!hasFundamentals(p)) {
    return fundamentalsLater(p)
      ? <span className="cursor-not-allowed text-slate-300 dark:text-slate-600" title={t('No ticker page for ETFs and funds yet')} aria-disabled="true" data-fundamentals="later">↗</span>
      : <>{empty}</>;
  }
  return <FundamentalsLink p={p} className="font-semibold hover:text-[var(--brand)]">↗</FundamentalsLink>;
}

/** a security with a Stocks ticker page (a stock), so a link can open its Fundamentals window */
export const hasFundamentals = (p: Position): boolean => !!fundamentalsFrame(p, false) && !!fundamentalsUrl(p);

/**
 * Anything that opens a stock's Fundamentals window (the ↗ of Positions, a ticker of the 52-week card, owner 2026-12-02:
 * "make Near a 52-week high or low tickers clickable to open similar fundamental window"): the window grows out of it
 * like a card's ⤢; the frame loads only when opened, in this viewer's theme at that moment and its language
 */
export function FundamentalsLink({ p, className, children }: { p: Position; className: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const from = useRef<HTMLButtonElement>(null);
  const language = useStore(lang);
  const pr = useStore(prefs);
  const dark = open && typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const frame = fundamentalsFrame(p, dark, language);
  const page = fundamentalsUrl(p);
  const ticker = fundamentalsTicker(p);
  if (!frame || !page || !ticker) return <>{children}</>;
  const title = t('Fundamentals of {symbol}', { symbol: p.symbol });
  // the ticker page or the price chart (owner 2026-12-03 chose TradingView, app/tv-chart.ts): one choice for every
  // window, kept; the chart and its interval load only while the chart is shown
  const chart = pr.fundamentalsView === 'chart';
  const interval: Record<TvInterval, string> = { D: t('Daily'), W: t('Weekly'), M: t('Monthly') };
  const tools = (
    <>
      <Pills items={FUND_VIEWS} value={pr.fundamentalsView} label={t('Ticker page or price chart')} labelOf={(v) => (v === 'chart' ? t('Chart') : t('Fundamentals'))} onChange={(v) => setPrefs({ fundamentalsView: v })} />
      {chart && <Pills items={TV_INTERVALS} value={pr.fundamentalsInterval} label={t('Chart interval')} labelOf={(v) => interval[v]} onChange={(v) => setPrefs({ fundamentalsInterval: v })} />}
      <a href={chart ? tvChartUrl(ticker) : page} target="_blank" rel="noreferrer" className="text-sm underline decoration-dotted hover:text-[var(--brand)]">{t('Open in a new tab')} ↗</a>
    </>
  );
  return (
    <>
      <button ref={from} type="button" className={className} title={title} aria-label={title} onClick={() => setOpen(true)} data-fundamentals>{children}</button>
      <Zoom open={open} title={title} origin={from} onClose={() => setOpen(false)} tools={tools}>
        {chart
          ? <TvChart ticker={ticker} interval={pr.fundamentalsInterval} dark={dark} language={language} className="h-[78vh] w-full overflow-hidden rounded-lg" />
          : <iframe src={frame} title={title} className="h-[78vh] w-full rounded-lg border-0 bg-white dark:bg-slate-950" data-fundamentals-frame />}
      </Zoom>
    </>
  );
}
