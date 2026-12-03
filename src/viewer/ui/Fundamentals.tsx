/// <reference lib="esnext" />
import { useEffect, useRef, useState } from 'react';
import type { Position } from '../../shared/model';
import { fundamentalsFrame, fundamentalsLater, fundamentalsTicker, fundamentalsUrl, reopens } from '../app/fundamentals';
import { lang, t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { shownPicked } from '../app/multi';
import { asSplit, paneDir } from '../app/split';
import { FUND_VIEWS, TV_INTERVALS, tvChartUrl, type TvInterval } from '../app/tv-chart';
import { MultiPills } from './MultiPills';
import { BELOW_LG_QUERY, PHONE_QUERY, useMedia } from './useMedia';
import { TipLink } from './TipLink';
import { useWidth } from './useWidth';
import { Pills } from './Pills';
import { CORNER_BUTTON, ResetIcon } from './icons';
import { SplitPanes } from './SplitPanes';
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
// set once a link reopened the window kept from before the reload, so the other links of that symbol do not open theirs
let reopened = false;

export function FundamentalsLink({ p, className, children }: { p: Position; className: string; children: React.ReactNode }) {
  const [open, setOpenState] = useState(false);
  // the open window is kept in the prefs, so a reload opens it again (owner 2026-12-03)
  const setOpen = (on: boolean): void => { setOpenState(on); setPrefs({ fundamentalsOpen: on ? p.symbol : '' }); };
  useEffect(() => {
    if (!reopens(prefs.get().fundamentalsOpen, p.symbol, reopened)) return;
    reopened = true;
    setOpenState(true);
  }, [p.symbol]);
  const [drawn, setDrawn] = useState(0);
  const from = useRef<HTMLButtonElement>(null);
  const language = useStore(lang);
  const pr = useStore(prefs);
  // the words of the intervals only on a wide screen: below lg they pushed ✕ to a line of its own (owner 2026-12-03:
  // "if we make window smaller we should start seeing M W D, not later")
  const narrow = useMedia(BELOW_LG_QUERY);
  const [charts, chartsWidth] = useWidth<HTMLDivElement>();
  const phone = useMedia(PHONE_QUERY);
  const dark = open && typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const frame = fundamentalsFrame(p, dark, language);
  const page = fundamentalsUrl(p);
  const ticker = fundamentalsTicker(p);
  if (!frame || !page || !ticker) return <>{children}</>;
  const title = t('Fundamentals of {symbol}', { symbol: p.symbol });
  // the ticker page or the price chart (owner 2026-12-03 chose TradingView, app/tv-chart.ts): one choice for every
  // window, kept; the chart and its interval load only while the chart is shown
  const chart = pr.fundamentalsView === 'chart';
  // several intervals at once (owner 2026-12-03), the charts in the order the chips were clicked, none chosen shows all
  // three M W D; below lg the letters, wider screens the words ("on mobile use D W and M instead of full words")
  const interval: Record<TvInterval, string> = narrow ? { D: 'D', W: 'W', M: 'M' } : { D: t('Daily'), W: t('Weekly'), M: t('Monthly') };
  const shown = shownPicked(pr.fundamentalsIntervals, TV_INTERVALS);
  // side by side while each chart gets its least width (narrower, TradingView cuts its price scale off), else one under
  // another; each set of charts keeps its own widths or heights, dragged on the borders between them
  const set = shown.join(',');
  const sizes = asSplit(pr.fundamentalsSplit[set], shown.length);
  const saveSizes = (v: number[]) => setPrefs({ fundamentalsSplit: { ...prefs.get().fundamentalsSplit, [set]: v } });
  // ↻ draws the charts again as they open (owner 2026-12-03: "if i want to reset i will click refresh and it should
  // refresh to standard"): each one's own history range, equal widths
  const reset = () => {
    const rest = { ...prefs.get().fundamentalsSplit };
    delete rest[set];
    setPrefs({ fundamentalsSplit: rest });
    setDrawn((n) => n + 1);
  };
  // the ticker opens the same page or chart in a new tab, its ↗ right after it, the words in its tooltip (owner 2026-12-03:
  // "this text [Open in a new tab] is not needed, it can be tooltip", "arrow should be right next to ticker"); a phone
  // shows only the ticker, so the controls stay on its line
  const link = <TipLink href={chart ? tvChartUrl(ticker) : page} tip={t('Open in a new tab')} className="whitespace-nowrap underline-offset-4 hover:underline">{p.symbol} ↗</TipLink>;
  const heading = phone ? link : <>{t('Fundamentals of')} {link}</>;
  // the intervals left of the Chart or Fundamentals switch (F below lg), in the same track look (owner 2026-12-03: "use our option
  // style ... and to the left of this when we checked charts add our ranges M W D")
  const tools = (
    <>
      {chart && <MultiPills items={TV_INTERVALS} value={pr.fundamentalsIntervals} label={t('Chart intervals')} title={t('Several at once, the charts in the order clicked; none on: all three')} labelOf={(v) => interval[v]} onChange={(v) => setPrefs({ fundamentalsIntervals: v })} name="intervals" picked track />}
      <Pills items={FUND_VIEWS} value={pr.fundamentalsView} label={t('Ticker page or price chart')} labelOf={(v) => (v === 'chart' ? t('Chart') : narrow ? t('F') : t('Fundamentals'))} onChange={(v) => setPrefs({ fundamentalsView: v })} />
      {chart && <button type="button" className={CORNER_BUTTON} title={t('Back to the standard view')} aria-label={t('Back to the standard view')} onClick={reset} data-tv-reset><ResetIcon /></button>}
    </>
  );
  return (
    <>
      <button ref={from} type="button" className={className} title={title} aria-label={title} onClick={() => setOpen(true)} data-fundamentals>{children}</button>
      <Zoom open={open} title={title} heading={heading} oneLine origin={from} onClose={() => setOpen(false)} tools={tools}>
        {chart
          // one chart per interval: side by side, or one under another when the window is too narrow for that
          ? <div ref={charts} className="h-[78vh] w-full" data-tv-charts={shown.join(' ')}>
              <SplitPanes dir={paneDir(chartsWidth || 9999, shown.length)} sizes={sizes} onChange={saveSizes} label={t('Chart sizes')}>
                {shown.map((iv) => <TvChart key={`${iv}-${drawn}`} ticker={ticker} interval={iv} dark={dark} language={language} className="h-full w-full overflow-hidden rounded-lg" />)}
              </SplitPanes>
            </div>
          : <iframe src={frame} title={title} className="h-[78vh] w-full rounded-lg border-0 bg-white dark:bg-slate-950" data-fundamentals-frame />}
      </Zoom>
    </>
  );
}
