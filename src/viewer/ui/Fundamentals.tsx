/// <reference lib="esnext" />
import { useEffect, useId, useRef, useState } from 'react';
import type { Position } from '../../shared/model';
import { fundamentalsFrame, fundamentalsLater, fundamentalsTicker, fundamentalsUrl, reopens, STOCKS_ORIGIN } from '../app/fundamentals';
import { lang, t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { createStore } from '../../shared/store';
import { shownPicked } from '../app/multi';
import { asSplit, paneDir } from '../app/split';
import { centredFit, CHART_HEAD_STEPS, chartHeadLook, STRIP_LEAST, TOOLS_GAP } from '../app/head-fit';
import { pickCompanyName } from '../app/company-name';
import { activeTab, headTabs } from '../app/embed-tabs';
import { preloadPage } from '../app/page-preload';
import { FUND_VIEWS, TV_INTERVALS, focusChart, tvChartUrl, unfocusChart, type FundView, type TvInterval } from '../app/tv-chart';
import type { ScrollMove, ScrollWhy } from '../app/fund-scroll';
import { MultiPills } from './MultiPills';
import { TipLink } from './TipLink';
import { useWidth } from './useWidth';
import { useWidths } from './useWidths';
import { Pills, PLATE } from './Pills';
import { Switch } from './Switch';
import { CORNER_BUTTON, ExpandIcon, ResetIcon, ShrinkIcon } from './icons';
import { FrameLoading } from './FrameLoading';
import { FundScroll } from './FundScroll';
import { SplitPanes } from './SplitPanes';
import { TvChart } from './TvChart';
import { TvShield } from './TvShield';
import { useCompanyName } from './useCompanyName';
import { useEmbedLoading } from './useEmbedLoading';
import { useEmbedTabs } from './useEmbedTabs';
import { useHeadSlide } from './useHeadSlide';
import { usePrefs, useStore } from './useStore';
import { Zoom, ZOOM_SUB } from './Zoom';

// The Fundamentals cell of Positions (owner 2026-12-01: just an arrow; an ETF a disabled one until the ETFs hub has a
// ticker page): a stock's arrow opens its Stocks ticker page in a window over Positions, grown out of the arrow like a
// card's ⤢ (app/fundamentals.ts), with a link to the same page in a new tab; the window's frame loads only when opened
export function FundamentalsCell({ p, empty }: { p: Position; empty: React.ReactNode }) {
  if (!hasFundamentals(p)) {
    return fundamentalsLater(p)
      ? <span className="cursor-not-allowed text-slate-300 dark:text-slate-600" title={t('No ticker page for ETFs and funds yet')} aria-disabled="true" data-fundamentals="later">↗</span>
      : <>{empty}</>;
  }
  return <FundamentalsLink p={p} className="font-semibold hover:text-brand">↗</FundamentalsLink>;
}

/** a security with a Stocks ticker page (a stock), so a link can open its Fundamentals window */
export const hasFundamentals = (p: Position): boolean => !!fundamentalsFrame(p, false) && !!fundamentalsUrl(p);

// a chart's own ⤢ or ⤡: a small square over the top right corner of its price scale, on the chart's dark or light card
const PANE_BUTTON = 'absolute right-1 top-1 z-10 grid h-7 w-7 place-items-center rounded-md bg-white/80 text-slate-600 outline-none transition-colors hover:text-slate-900 keys-focus:text-brand dark:bg-slate-900/80 dark:text-slate-300 dark:hover:text-white';

// the words of the intervals, said in the app's language when drawn
const WORDS: Record<TvInterval, () => string> = { D: () => t('Daily'), W: () => t('Weekly'), M: () => t('Monthly') };

// the one window kept drawn while closed (ui/Zoom.tsx keep), the last one opened: its charts keep their zoom and position
// for the next open until ↻; opening another symbol's window lets the old one go, so only one set of frames stays alive
const keptWindow = createStore<string>('');
// a closed window is let go this long after ✕, once Zoom's shrinking (280 ms) is over
const CLOSE_MS = 400;

// set once a link reopened the window kept from before the reload, so the other links of that symbol do not open theirs
let reopened = false;

/**
 * Anything that opens a stock's Fundamentals window (the ↗ of Positions, a ticker of the 52-week card, owner 2026-12-02:
 * "make Near a 52-week high or low tickers clickable to open similar fundamental window"): the window grows out of it
 * like a card's ⤢; the frame loads only when opened, in this viewer's theme at that moment and its language
 */
export function FundamentalsLink({ p, className, children }: { p: Position; className: string; children: React.ReactNode }) {
  const [open, setOpenState] = useState(false);
  const from = useRef<HTMLButtonElement>(null);
  // the open window is kept in the prefs, so a reload opens it again (owner 2026-12-03)
  const me = useId();
  const kept = useStore(keptWindow) === me;
  // a window opened by a click starts at the chart (owner 2026-12-08: "first what I want to see is our Chart tab"); a
  // reload opens it again on the view it had (the effect below)
  const setOpen = (on: boolean): void => {
    setOpenState(on);
    if (on) keptWindow.set(me);
    setPrefs(on ? { fundamentalsOpen: p.symbol, fundamentalsView: 'chart' } : { fundamentalsOpen: '' });
  };
  useEffect(() => {
    if (!reopens(prefs.get().fundamentalsOpen, p.symbol, reopened)) return;
    reopened = true;
    keptWindow.set(me);
    setOpenState(true);
  }, [p.symbol]);
  const ticker = fundamentalsTicker(p);
  const title = t('Fundamentals of {symbol}', { symbol: p.symbol });
  // the window (its stores, widths and the controls drawn in every look) exists only while it is open, kept, or closing: a
  // Positions row that was never opened pays for the button alone (review PERF10)
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (open) { setClosing(true); return undefined; }
    if (!closing) return undefined;
    const id = setTimeout(() => setClosing(false), CLOSE_MS);
    return () => clearTimeout(id);
  }, [open]);
  if (!fundamentalsFrame(p, false) || !fundamentalsUrl(p) || !ticker) return <>{children}</>;
  return (
    <>
      <button ref={from} type="button" className={className} title={title} aria-label={title} onClick={() => setOpen(true)} data-fundamentals>{children}</button>
      {(open || kept || closing) && <FundamentalsWindow p={p} open={open} kept={kept} title={title} from={from} onClose={() => setOpen(false)} />}
    </>
  );
}

/** the window of one symbol: the charts or the ticker page in a Zoom, grown out of the button `from` */
function FundamentalsWindow({ p, open, kept, title, from, onClose }: { p: Position; open: boolean; kept: boolean; title: string; from: React.RefObject<HTMLButtonElement | null>; onClose: () => void }) {
  const [drawn, setDrawn] = useState(0);
  // the charts and the ticker page are two views of one scroll (ui/FundScroll.tsx, app/fund-scroll.ts): each view is drawn
  // from its first visit on (the page also from a hover of the rail or the first pixel scrolled toward it) and stays drawn,
  // so the charts keep their zoom and the page its scroll
  const [seen, setSeen] = useState({ chart: false, page: false });
  const near = (v: FundView): void => setSeen((s) => (s[v] ? s : { ...s, [v]: true }));
  const language = useStore(lang);
  const pr = usePrefs('fundamentalsBefore', 'fundamentalsIntervals', 'fundamentalsSplit', 'fundamentalsView', 'tvShield');
  // the last view asked for by the pill, the rail or the Stocks page: a new n scrolls the window there (what asked says how,
  // the end of the page brings the chart in from below)
  const [move, setMove] = useState<ScrollMove>({ to: pr.fundamentalsView, why: 'pill', n: 0 });
  const go = (to: FundView, why: ScrollWhy): void => { setMove((m) => ({ to, why, n: m.n + 1 })); setPrefs({ fundamentalsView: to }); };
  const [charts, chartsWidth] = useWidth<HTMLElement>();
  // the words only while they fit on the title's line (owner 2026-12-03: "if we make window smaller we should start seeing
  // M W D", then "you started shortener too early", "lets start short charts M W D first, then F and C"): every look of the
  // controls is measured in an invisible copy, the ticker as drawn, the head is as wide as the charts or the page under it
  const [looksBox, looks] = useWidths<HTMLSpanElement>();
  const [headingBox, headingWidth] = useWidth<HTMLSpanElement>();
  // the theme of the page, read on every draw also while closed: a kept window must not redraw its charts on close
  const dark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const frame = fundamentalsFrame(p, dark, language);
  const page = fundamentalsUrl(p);
  const ticker = fundamentalsTicker(p);
  // the ticker page or the price chart (owner 2026-12-03 chose TradingView, app/tv-chart.ts): one choice for every
  // window, kept; the chart and its interval load only while the chart is shown
  const view = pr.fundamentalsView;
  const chart = view === 'chart';
  useEffect(() => { if (open) setSeen((s) => (s[view] ? s : { ...s, [view]: true })); }, [open, view]);
  // the ticker page starts loading right after the charts have (owner 2026-12-08: "right after we loadded trading view chart
  // we must start preload othrs ... to have it already smooth view when its needed", "it would be nice to preload before we
  // get into the point when we need this data already"): it waits under the charts (ui/FundScroll.tsx) and is
  // mounted once every chart on screen has shown, so the later switch to Fundamentals finds it drawn
  const shown = shownPicked(pr.fundamentalsIntervals, TV_INTERVALS);
  const [shownCharts, setShownCharts] = useState<ReadonlySet<string>>(new Set());
  const chartShown = (iv: string): void => setShownCharts((d) => (d.has(iv) ? d : new Set(d).add(iv)));
  useEffect(() => {
    if (open && seen.chart && preloadPage(shown, shownCharts)) setSeen((s) => (s.page ? s : { ...s, page: true }));
  }, [open, seen.chart, shown.join(','), shownCharts]);
  // a spinner over the ticker page until Stocks says it has drawn its data, a note when it has none or failed (owner
  // 2026-12-08: "we dont know if it was loading or there are no data", app/frame-loading.ts); the page asks for the chart
  // with its Chart pill, a pull past its top or past its end (app/frame-loading.ts readEmbedGo)
  const stocksFrame = useRef<HTMLIFrameElement>(null);
  const pageLoad = useEmbedLoading(stocksFrame, frame ?? '', ticker ?? '', STOCKS_ORIGIN, !!frame && !!ticker && seen.page, (from) => go('chart', from));
  // the sections of the ticker page in the head (owner 2026-12-08: "then finally these chips", app/embed-tabs.ts): drawn
  // only once the page said it hides its own title and strip, so they are never shown twice nor missing
  const sections = useEmbedTabs(stocksFrame, frame ?? '', ticker ?? '', STOCKS_ORIGIN, !!frame && !!ticker && seen.page);
  const strip = headTabs(sections.tabs);
  // the company name after the ticker (app/company-name.ts): the name the page in the frame says, else the Stocks file
  // read when the window first opens, else Fidelity's description; nothing while the file loads
  const feedName = useCompanyName(ticker, seen.chart || seen.page);
  const name = pickCompanyName({ frame: sections.tabs?.name ?? '', feed: feedName, description: p.description ?? '' });
  const trackBox = useRef<HTMLSpanElement>(null);
  const restBox = useRef<HTMLSpanElement>(null);
  useHeadSlide(view, open, trackBox, restBox);
  if (!frame || !page || !ticker) return null;
  // several intervals at once (owner 2026-12-03), the charts in the order the chips were clicked, none chosen shows all
  // three M W D; the letters when the words do not fit ("on mobile use D W and M instead of full words")
  // side by side while each chart gets its least width (narrower, TradingView cuts its price scale off), else one under
  // another; each set of charts keeps its own widths or heights, dragged on the borders between them
  const set = shown.join(',');
  const sizes = asSplit(pr.fundamentalsSplit[set], shown.length);
  const saveSizes = (v: number[]) => setPrefs({ fundamentalsSplit: { ...prefs.get().fundamentalsSplit, [set]: v } });
  // ↻ draws the charts again as they open (owner 2026-12-03: "if i want to reset i will click refresh and it should
  // refresh to standard"): each in TradingView's own view of its interval, equal widths
  const reset = () => {
    const rest = { ...prefs.get().fundamentalsSplit };
    delete rest[set];
    setPrefs({ fundamentalsSplit: rest });
    setDrawn((n) => n + 1);
  };
  // the ticker opens the same page or chart in a new tab, its ↗ right after it, the words in its tooltip (owner 2026-12-03:
  // "this text [Open in a new tab] is not needed, it can be tooltip", "arrow should be right next to ticker"); the head
  // is only the ticker, never "Fundamentals of" ("is wrong text, lets use simply ticker")
  const link = <TipLink href={chart ? tvChartUrl(ticker) : page} tip={t('Open in a new tab')} className="whitespace-nowrap underline-offset-4 hover:underline">{p.symbol} ↗</TipLink>;
  const heading = <span ref={headingBox} className="inline-block">{link}</span>;
  // the charts ⤡ brings back on a single chart, if it came from several (app/tv-chart.ts unfocusChart)
  const back = unfocusChart(shown, pr.fundamentalsBefore);
  const focus = (iv: TvInterval): void => { const f = focusChart(shown, iv); setPrefs({ fundamentalsIntervals: f.intervals, fundamentalsBefore: f.before }); };
  // Chart | Fundamentals first, so it keeps its place when the charts and the ticker page take turns (owner 2026-12-08: "then
  // in a middle "Chart | Fundamentals" options"), then on the charts ↻, the switch and the intervals in the same track
  // look (owner 2026-12-03: "use our option style ... add our ranges M W D", "refresh button must be added before M W D")
  // 2026-12-09: one centred group, the view's controls swap, plan ticker-window-head-pills-9fe29c0d
  type Look = ReturnType<typeof chartHeadLook>;
  const off = () => undefined;
  // Chart | Fundamentals: on the Chart view after the chart's controls, on the page view before the sections
  const viewTrack = (look: Look, live: boolean) => (
    <Pills items={FUND_VIEWS} value={pr.fundamentalsView} label={live ? t('Ticker page or price chart') : ''}
      labelOf={(v) => (v === 'chart' ? (look.shortChart ? t('C') : t('Chart')) : look.shortFundamentals ? t('F') : t('Fundamentals'))}
      onChange={live ? (v) => go(v, 'pill') : off} className="flex-none" />
  );
  // only on the Chart view (owner 2026-12-09: "when Chart selected ... see from chart side all this controls"): ↺, the
  // switch on a plate of the tracks' height, the intervals on one track
  const chartControls = (look: Look, live: boolean) => (
    <>
      <button type="button" className={CORNER_BUTTON} title={t('Back to the standard view')} aria-label={t('Back to the standard view')} onClick={live ? reset : off} {...(live ? { 'data-tv-reset': true } : {})}><ResetIcon /></button>
      <span className={`hidden items-center px-2.5 py-1 sm:[@media(pointer:fine)]:inline-flex ${PLATE}`} title={t('On: the wheel over a chart scrolls the window until you click the chart. Off: the wheel always zooms the chart')}>
        <Switch checked={pr.tvShield} onChange={live ? (on) => setPrefs({ tvShield: on }) : off} className="whitespace-nowrap text-xs font-medium text-slate-600 dark:text-slate-300" trackClassName={pr.tvShield ? 'text-brand' : ''}>{t('Click for TradingView')}</Switch>
      </span>
      <MultiPills items={TV_INTERVALS} value={pr.fundamentalsIntervals} label={live ? t('Chart intervals') : ''} title={t('Several at once, the charts in the order clicked; none on: all three')} labelOf={(v) => (look.letters ? v : WORDS[v]())} onChange={live ? (v) => setPrefs({ fundamentalsIntervals: v }) : off} name={live ? 'intervals' : undefined} picked track />
    </>
  );
  // every look of both views is measured in an invisible copy, so a switch knows its look in the same draw
  const copies = (forChart: boolean) => Array.from({ length: CHART_HEAD_STEPS }, (_, i) => {
    const look = chartHeadLook(i, forChart);
    return <span key={`${forChart ? 'c' : 'p'}${i}`} className="flex w-max items-center gap-2 whitespace-nowrap">{viewTrack(look, false)}{forChart && chartControls(look, false)}</span>;
  });
  const nameWidth = looks[2 * CHART_HEAD_STEPS] ?? 0;
  const mine = chart ? looks.slice(0, CHART_HEAD_STEPS) : looks.slice(CHART_HEAD_STEPS, 2 * CHART_HEAD_STEPS);
  const fit = centredFit(chartsWidth, headingWidth, nameWidth, mine, !chart && strip.length > 0 ? TOOLS_GAP + STRIP_LEAST : 0);
  const look = chartHeadLook(fit.step, chart);
  // the controls of the view shown, never both (owner 2026-12-09): the chart's, or the sections of the ticker page on one
  // track of their own width that scrolls inside when the sides are at their least. Each stands on its own pill's side of
  // Chart | Fundamentals (owner 2026-12-09: "in between [the name] and [Chart | Fundamentals] when chart is selected we
  // should see [↺, the switch, the intervals]"): the chart's on the left, the sections on the right; keyed, so a switch
  // moves the two boxes and keeps them (the slide reads the track's place, useHeadSlide)
  const trackNode = <span key="view" ref={trackBox} className="flex-none" data-head-view>{viewTrack(look, true)}</span>;
  const restNode = (chart || strip.length > 0) ? (
    <span key="rest" ref={restBox} className="flex min-w-0 items-center gap-2" data-head-rest={view}>
      {chart ? chartControls(look, true) : (
        <Pills items={strip.map((s) => s.id)} value={activeTab(sections.tabs)} label={t('Sections of the ticker page')}
          labelOf={(id) => strip.find((s) => s.id === id)?.label ?? id} onChange={sections.jump} dense edges wide
          prevLabel={t('Previous sections')} nextLabel={t('Next sections')} className="min-w-0 flex-initial" />
      )}
    </span>
  ) : null;
  const tools = (
    <>
      {chart ? [restNode, trackNode] : [trackNode, restNode]}
      {/* every look of both views and the name, in an invisible copy that takes no room (never seen, never reached by Tab) */}
      <span ref={looksBox} inert aria-hidden className="pointer-events-none invisible absolute left-0 top-0 w-0 overflow-hidden" data-head-looks>
        {copies(true)}
        {copies(false)}
        <span className={`block w-max whitespace-nowrap ${ZOOM_SUB}`}>{name}</span>
      </span>
    </>
  );
  // one chart per interval: side by side, or one under another when the window is too narrow for that
  // the window is the whole screen but the gutter (Zoom wide): the charts or the page take all the room under the
  // head, no share of the viewport (owner 2026-12-08: "i still see quite a lot of non used space in bottom")
  const chartView = (
    <div className="h-full w-full" data-tv-charts={shown.join(' ')}>
      <SplitPanes dir={paneDir(chartsWidth || 9999, shown.length)} sizes={sizes} onChange={saveSizes} label={t('Chart sizes')}>
        {shown.map((iv) => (
          // ⤢ in each chart's top right corner, over its price scale: only this chart (focusChart); on a single
          // chart that came from several, ⤡ brings them back. The chart keeps its key, so its zoom stays. Over the
          // chart a shield keeps the wheel for the window's scroll until the chart is clicked (ui/TvShield.tsx)
          <div key={`${iv}-${drawn}`} className="relative h-full w-full" data-tv-pane={iv}>
            <TvChart ticker={ticker} interval={iv} onShown={() => chartShown(iv)} dark={dark} language={language} className="h-full w-full overflow-hidden rounded-lg" loading={t('Loading {symbol} chart…', { symbol: p.symbol })} failed={t('Could not load the {symbol} chart', { symbol: p.symbol })} />
            <TvShield on={pr.tvShield} hint={t('Click the chart to zoom with the wheel')} resetOn={view} />
            {shown.length > 1
              ? <button type="button" className={PANE_BUTTON} title={t('Only this chart')} aria-label={t('Only this chart')} onClick={() => focus(iv)} data-tv-focus={iv}><ExpandIcon /></button>
              : back && <button type="button" className={PANE_BUTTON} title={t('Back to the charts before')} aria-label={t('Back to the charts before')} onClick={() => setPrefs({ fundamentalsIntervals: back, fundamentalsBefore: [] })} data-tv-unfocus><ShrinkIcon /></button>}
          </div>
        ))}
      </SplitPanes>
    </div>
  );
  const pageView = (
    <div className="absolute inset-0" data-fundamentals-room>
      <iframe ref={stocksFrame} src={frame} title={title} onLoad={pageLoad.onLoad} className="absolute inset-0 h-full w-full rounded-lg border-0 bg-slate-50 dark:bg-slate-950" style={{ colorScheme: dark ? 'dark' : 'light' }} data-fundamentals-frame />
      <FrameLoading state={pageLoad.state} text={pageLoad.state === 'empty' ? t('No data for {symbol}', { symbol: p.symbol }) : pageLoad.state === 'error' ? t('Could not load {symbol}: open it in a new tab with ↗ above', { symbol: p.symbol }) : t('Loading {symbol}…', { symbol: p.symbol })} />
    </div>
  );
  return (
    <Zoom open={open} keep={kept} title={title} heading={heading} flow sub={name} side={fit.side} origin={from} onClose={onClose} tools={tools}>
      <FundScroll view={view} move={move} open={open} boxRef={charts} chart={seen.chart && chartView} page={seen.page && pageView}
        onView={(v) => setPrefs({ fundamentalsView: v })} onNear={near} onRail={() => go('page', 'rail')} railLabel={t('Fundamentals')} railTitle={t('Down to the fundamentals page')} />
    </Zoom>
  );
}
