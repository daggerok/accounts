/// <reference lib="esnext" />
import { useEffect, useMemo, useRef, useState } from 'react';
import { chartTicker, fundamentalsFrame, fundamentalsUrl, STOCKS_ORIGIN } from '../app/fundamentals';
import { lang, t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { closeFundamentals, followFundamentals, fundWindow, type Charted } from '../app/fund-window';
import { readStocksMessage } from '../app/stocks-ticker';
import { shownPicked } from '../app/multi';
import { asSplit, paneDir } from '../app/split';
import { centredFit, CHART_HEAD_STEPS, chartHeadLook, HEAD_OWN_LINE, STRIP_LEAST, TOOLS_GAP } from '../app/head-fit';
import { pickCompanyName } from '../app/company-name';
import { activeTab, headTabs } from '../app/embed-tabs';
import { headSwitches, type EmbedSwitches } from '../app/embed-switches';
import { markLoading, markShown, preloadPage } from '../app/page-preload';
import { FUND_VIEWS, TV_INTERVALS, focusChart, tvChartUrl, unfocusChart, type FundView, type TvInterval } from '../app/tv-chart';
import type { ScrollMove, ScrollWhy } from '../app/fund-scroll';
import { MultiPills } from './MultiPills';
import { TipLink } from './TipLink';
import { useWidth } from './useWidth';
import { useWidths } from './useWidths';
import { PHONE_QUERY, useMedia } from './useMedia';
import { Pills, PLATE } from './Pills';
import { Switch } from './Switch';
import { CORNER_BUTTON, ExpandIcon, ResetIcon, ShrinkIcon } from './icons';
import { PaneButton } from './PaneButton';
import { FrameLoading } from './FrameLoading';
import { FundScroll } from './FundScroll';
import { SplitPanes } from './SplitPanes';
import { TvChart } from './TvChart';
import { TvShield } from './TvShield';
import { useCompanyName } from './useCompanyName';
import { useEmbedLoading } from './useEmbedLoading';
import { useEmbedScroll } from './useEmbedScroll';
import { useEmbedSwitches } from './useEmbedSwitches';
import { useEmbedTabs } from './useEmbedTabs';
import { useHeadSlide } from './useHeadSlide';
import { usePrefs, useStore } from './useStore';
import { Zoom, ZOOM_SUB } from './Zoom';
import { TickerText } from './TickerText';

// the words of the intervals, said in the app's language when drawn
const WORDS: Record<TvInterval, () => string> = { D: () => t('Daily'), W: () => t('Weekly'), M: () => t('Monthly') };


/**
 * The one Fundamentals window of the app, drawn over whatever page is shown (owner 2026-12-09: "the Fundamentals window must
 * open from any page", "one window, one owner, as the Guide is"; app/fund-window.ts). It stays drawn after ✕ for the last
 * symbol, its charts keeping their zoom, and lets it go when another symbol opens (App opens a window saved open again after
 * a reload, app/fund-window.ts reopenFundamentals). The frames load only when the window is first opened
 */
export function FundamentalsHost() {
  const { p, open, origin, key, name } = useStore(fundWindow);
  // the button the window grows out of; one that left the page meanwhile (another page was shown) is no origin
  const from = useMemo(() => ({ get current() { return origin?.isConnected ? origin : null; } }), [origin]);
  if (!p) return null;
  // keyed by the window, not by the symbol: a ticker clicked inside the Stocks page changes `p` and keeps the frame (app/fund-window.ts followFundamentals)
  return <FundamentalsWindow key={key ?? p.symbol} p={p} open={open} said={name ?? ''} title={t('Charts of {symbol}', { symbol: p.symbol })} from={from} onClose={closeFundamentals} />;
}

/** the window of one symbol: the charts, and for a stock the ticker page under them, in a Zoom grown out of the ticker `from` */
function FundamentalsWindow({ p, open, said, title, from, onClose }: { p: Charted; open: boolean; said: string; title: string; from: React.RefObject<HTMLElement | null>; onClose: () => void }) {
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
  const phone = useMedia(PHONE_QUERY);
  // the words only while they fit on the title's line (owner 2026-12-03: "if we make window smaller we should start seeing
  // M W D", then "you started shortener too early", "lets start short charts M W D first, then F and C"): every look of the
  // controls is measured in an invisible copy, the ticker as drawn, the head is as wide as the charts or the page under it
  const [looksBox, looks] = useWidths<HTMLSpanElement>();
  const [headingBox, headingWidth] = useWidth<HTMLSpanElement>();
  // the theme of the page, read on every draw also while closed: a kept window must not redraw its charts on close
  const dark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  // the frame's own ticker: the one it was loaded with. A company opened inside it changes the ticker shown (p) but never the
  // frame's src, so it is not reloaded; a new theme or language loads it again, then at the ticker shown
  const loaded = useRef({ symbol: p.symbol, dark, language });
  if (loaded.current.dark !== dark || loaded.current.language !== language) loaded.current = { symbol: p.symbol, dark, language };
  const frame = fundamentalsFrame({ ...p, symbol: loaded.current.symbol }, dark, language);
  const page = fundamentalsUrl(p);
  const ticker = chartTicker(p);
  // the ticker page or the price chart (owner 2026-12-03 chose TradingView, app/tv-chart.ts): one choice for every
  // window, kept; the chart and its interval load only while the chart is shown
  // a security with no Stocks page (an ETF, a fund) has the charts alone: no pill, no rail, no page under them
  const hasPage = !!frame && !!page;
  const view: FundView = hasPage ? pr.fundamentalsView : 'chart';
  const chart = view === 'chart';
  useEffect(() => { if (open) setSeen((s) => (s[view] ? s : { ...s, [view]: true })); }, [open, view]);
  // the ticker page starts loading right after the charts have (owner 2026-12-08: "right after we loadded trading view chart
  // we must start preload othrs ... to have it already smooth view when its needed", "it would be nice to preload before we
  // get into the point when we need this data already"): it waits under the charts (ui/FundScroll.tsx) and is
  // mounted once every chart on screen has shown, so the later switch to Fundamentals finds it drawn. A chart drawn again
  // (↺, a new theme, put back on screen) leaves the set until it has shown again: its ⤢ and the borders between the charts
  // wait for it (owner 2026-12-09: "leave only spinners and then everything is ready - fade in each part")
  const shown = shownPicked(pr.fundamentalsIntervals, TV_INTERVALS);
  const [shownCharts, setShownCharts] = useState<ReadonlySet<string>>(new Set());
  const chartShown = (iv: string): void => setShownCharts((d) => markShown(d, iv));
  const chartLoading = (iv: string): void => setShownCharts((d) => markLoading(d, iv));
  const allShown = preloadPage(shown, shownCharts);
  useEffect(() => {
    if (open && hasPage && seen.chart && allShown) setSeen((s) => (s.page ? s : { ...s, page: true }));
  }, [open, seen.chart, allShown]);
  // a spinner over the ticker page until Stocks says it has drawn its data, a note when it has none or failed (owner
  // 2026-12-08: "we dont know if it was loading or there are no data", app/frame-loading.ts); the page asks for the chart
  // with its Chart pill, a pull past its top or past its end (app/frame-loading.ts readEmbedGo)
  const stocksFrame = useRef<HTMLIFrameElement>(null);
  const pageLoad = useEmbedLoading(stocksFrame, frame ?? '', ticker ?? '', STOCKS_ORIGIN, hasPage && !!ticker && seen.page, (from) => go('chart', from));
  // the sections of the ticker page in the head (owner 2026-12-08: "then finally these chips", app/embed-tabs.ts): drawn
  // only once the page said it hides its own title and strip, so they are never shown twice nor missing
  // `claim`: the head draws the period and view switches of the SEC sections too (it fits, app/embed-switches.ts), set after the fit below
  const [claim, setClaim] = useState(false);
  const sections = useEmbedTabs(stocksFrame, frame ?? '', ticker ?? '', STOCKS_ORIGIN, hasPage && !!ticker && seen.page, claim);
  const sw = useEmbedSwitches(stocksFrame, frame ?? '', ticker ?? '', STOCKS_ORIGIN, hasPage && !!ticker && seen.page);
  // the page's own scroll for the window's bars (owner 2026-12-09, app/fund-bars.ts): the page says it, a drag of the bar sets it
  const pageBars = useEmbedScroll(stocksFrame, frame ?? '', ticker ?? '', STOCKS_ORIGIN, !!frame && !!ticker && seen.page);
  const strip = headTabs(sections.tabs);
  // the company name after the ticker (app/company-name.ts): the name the page in the frame says, else the Stocks file
  // read when the window first opens, else Fidelity's description; nothing while the file loads
  const feedName = useCompanyName(ticker, seen.chart || seen.page);
  // a company opened inside the page: the window follows it (the page says its ticker, `followFundamentals`); only this window's own frame counts
  useEffect(() => {
    if (!open) return undefined;
    const hear = (e: MessageEvent): void => {
      const own = stocksFrame.current?.contentWindow;
      if (!own || e.source !== own || e.origin !== STOCKS_ORIGIN) return;
      const m = readStocksMessage(e.data);
      if (m) followFundamentals(m.ticker, m.name);
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [open]);
  const name = pickCompanyName({ frame: sections.tabs?.name || said, feed: feedName, description: p.description ?? '' });
  const trackBox = useRef<HTMLSpanElement>(null);
  const restBox = useRef<HTMLSpanElement>(null);
  useHeadSlide(view, open, trackBox, restBox);
  if (!ticker) return null;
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
    setShownCharts(new Set());
    setDrawn((n) => n + 1);
  };
  // the ticker opens the same page or chart in a new tab, its ↗ right after it, the words in its tooltip (owner 2026-12-03:
  // "this text [Open in a new tab] is not needed, it can be tooltip", "arrow should be right next to ticker"); the head
  // is only the ticker, never "Fundamentals of" ("is wrong text, lets use simply ticker")
  const link = <TipLink href={chart || !page ? tvChartUrl(ticker) : page} tip={t('Open in a new tab')} className="whitespace-nowrap underline-offset-4 hover:underline"><TickerText symbol={p.symbol} /> ↗</TipLink>;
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
  // a security with no Stocks page (an ETF, a fund) has the charts alone: no pill
  const viewTrack = (look: Look, live: boolean) => !hasPage ? null : (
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
  // the width of the switches in each look, measured in invisible copies after the name's (none while the page has said none)
  const rightLooks = sw.switches ? looks.slice(2 * CHART_HEAD_STEPS + 1, 3 * CHART_HEAD_STEPS + 1) : [];
  const pageLooks = looks.slice(CHART_HEAD_STEPS, 2 * CHART_HEAD_STEPS);
  const pageFit = centredFit(chartsWidth, headingWidth, nameWidth, pageLooks, strip.length > 0 ? TOOLS_GAP + STRIP_LEAST : 0, undefined, rightLooks, phone);
  const fit = chart ? centredFit(chartsWidth, headingWidth, nameWidth, mine, 0, undefined, [], phone) : pageFit;
  // who draws the switches: the head when the whole head fits with them (pageFit.end), else the page's own row; before the page
  // has said its switches, the head claims them when it is wide enough that they probably fit
  const wantSwitches = sw.switches ? pageFit.end : !phone && chartsWidth >= HEAD_OWN_LINE;
  useEffect(() => setClaim(wantSwitches), [wantSwitches]);
  const look = chartHeadLook(fit.step, chart);
  // the controls of the view shown, never both (owner 2026-12-09): the chart's, or the sections of the ticker page on one
  // track of their own width that scrolls inside when the sides are at their least. Each stands on its own pill's side of
  // Chart | Fundamentals (owner 2026-12-09: "in between [the name] and [Chart | Fundamentals] when chart is selected we
  // should see [↺, the switch, the intervals]"): the chart's on the left, the sections on the right; keyed, so a switch
  // moves the two boxes and keeps them (the slide reads the track's place, useHeadSlide)
  const trackNode = hasPage ? <span key="view" ref={trackBox} className="flex-none" data-head-view>{viewTrack(look, true)}</span> : null;
  const restNode = (chart || strip.length > 0) ? (
    <span key="rest" ref={restBox} className="flex min-w-0 items-center gap-2" data-head-rest={view}>
      {chart ? chartControls(look, true) : (
        <Pills items={strip.map((s) => s.id)} value={activeTab(sections.tabs)} label={t('Sections of the ticker page')}
          labelOf={(id) => strip.find((s) => s.id === id)?.label ?? id} onChange={sections.jump} dense edges wide
          prevLabel={t('Previous sections')} nextLabel={t('Next sections')} className="min-w-0 flex-initial" />
      )}
    </span>
  ) : null;
  // Annual Quarters TTM and Charts Table (the page's state, ui/Pills): live in the head, and in the invisible copies to measure them
  const switchGroup = (s: EmbedSwitches, lk: Look, live: boolean) => (
    <span className="flex flex-none items-center gap-2" {...(live ? { 'data-head-switches': true } : {})}>
      <Pills items={s.periods.map((x) => x.id)} value={s.period} label={live ? s.labels.period : ''}
        labelOf={(id) => { const x = s.periods.find((o) => o.id === id)!; return lk.letters ? x.short : x.label; }}
        disabledOf={(id) => (s.busy ? t('Loading {symbol}…', { symbol: p.symbol }) : s.periods.find((o) => o.id === id)?.off ?? null)}
        onChange={live ? (id) => sw.set({ period: id }) : off} className="flex-none" />
      <Pills items={s.views.map((x) => x.id)} value={s.view} label={live ? s.labels.view : ''}
        labelOf={(id) => s.views.find((o) => o.id === id)?.label ?? id}
        disabledOf={() => (s.busy ? t('Loading {symbol}…', { symbol: p.symbol }) : null)}
        onChange={live ? (id) => sw.set({ view: id }) : off} className="flex-none" />
    </span>
  );
  const shownSwitches = !chart && pageFit.end ? headSwitches(sw.switches) : null;
  const tools = (
    <>
      {chart ? [restNode, trackNode] : [trackNode, restNode]}
      {/* every look of both views and the name, in an invisible copy that takes no room (never seen, never reached by Tab) */}
      <span ref={looksBox} inert aria-hidden className="pointer-events-none invisible absolute left-0 top-0 w-0 overflow-hidden" data-head-looks>
        {copies(true)}
        {copies(false)}
        <span className={`block w-max whitespace-nowrap ${ZOOM_SUB}`}>{name}</span>
        {sw.switches && Array.from({ length: CHART_HEAD_STEPS }, (_, i) => <span key={`s${i}`} className="flex w-max items-center gap-2 whitespace-nowrap">{switchGroup(sw.switches!, chartHeadLook(i, false), false)}</span>)}
      </span>
    </>
  );
  // one chart per interval: side by side, or one under another when the window is too narrow for that
  // the window is the whole screen but the gutter (Zoom wide): the charts or the page take all the room under the
  // head, no share of the viewport (owner 2026-12-08: "i still see quite a lot of non used space in bottom")
  const chartView = (
    <div className="h-full w-full" data-tv-charts={shown.join(' ')}>
      <SplitPanes dir={paneDir(chartsWidth || 9999, shown.length)} sizes={sizes} onChange={saveSizes} label={t('Chart sizes')} ready={allShown}>
        {shown.map((iv) => (
          // ⤢ in each chart's top right corner, over its price scale: only this chart (focusChart); on a single
          // chart that came from several, ⤡ brings them back, each only once its chart has shown (ui/PaneButton.tsx). The
          // chart keeps its key, so its zoom stays. Over the chart a shield keeps the wheel for the window's scroll until
          // the chart is clicked (ui/TvShield.tsx)
          <div key={`${iv}-${drawn}`} className="relative h-full w-full" data-tv-pane={iv}>
            <TvChart ticker={ticker} interval={iv} onShown={() => chartShown(iv)} onLoading={() => chartLoading(iv)} dark={dark} language={language} className="h-full w-full overflow-hidden rounded-lg" loading={t('Loading {symbol} chart…', { symbol: p.symbol })} failed={t('Could not load the {symbol} chart', { symbol: p.symbol })} />
            <TvShield on={pr.tvShield} hint={t('Click the chart to zoom with the wheel')} resetOn={view} />
            {shown.length > 1
              ? <PaneButton ready={shownCharts.has(iv)} label={t('Only this chart')} onClick={() => focus(iv)} data-tv-focus={iv}><ExpandIcon /></PaneButton>
              : back && <PaneButton ready={shownCharts.has(iv)} label={t('Back to the charts before')} onClick={() => setPrefs({ fundamentalsIntervals: back, fundamentalsBefore: [] })} data-tv-unfocus><ShrinkIcon /></PaneButton>}
          </div>
        ))}
      </SplitPanes>
    </div>
  );
  const pageView = (
    <div className="absolute inset-0" data-fundamentals-room>
      <iframe ref={stocksFrame} src={frame ?? undefined} title={title} onLoad={pageLoad.onLoad} className="absolute inset-0 h-full w-full rounded-lg border-0 bg-white dark:bg-slate-900" style={{ colorScheme: dark ? 'dark' : 'light' }} data-fundamentals-frame />
      <FrameLoading state={pageLoad.state} text={pageLoad.state === 'empty' ? t('No data for {symbol}', { symbol: p.symbol }) : pageLoad.state === 'error' ? t('Could not load {symbol}: open it in a new tab with ↗ above', { symbol: p.symbol }) : t('Loading {symbol}…', { symbol: p.symbol })} />
    </div>
  );
  return (
    <Zoom open={open} keep title={title} heading={heading} flow sub={name} side={fit.side} origin={from} onClose={onClose} tools={tools} end={shownSwitches ? switchGroup(shownSwitches, look, true) : undefined}>
      <FundScroll view={view} move={move} open={open} boxRef={charts} chart={seen.chart && chartView} page={hasPage && seen.page && pageView}
        onView={(v) => setPrefs({ fundamentalsView: v })} onNear={near} onRail={() => go('page', 'rail')} hasPage={hasPage} railLabel={t('Fundamentals')} railTitle={t('Down to the fundamentals page')}
        pageScroll={pageBars.page} onPageScroll={pageBars.scrollTo} />
    </Zoom>
  );
}
