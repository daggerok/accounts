import { useMemo, useRef, useState } from 'react';
import { CANDLE_INTERVALS } from '../../shared/candles';
import { periodsFor, shownPeriod, periodLabel, periodSlice, type Period, type Point } from '../../shared/history';
import type { Span } from '../../shared/viewport';
import { buildCandles, candleLine, candleState, drawable, firstOnOrAfter, periodStart, supportHint, type DaysProgress, type FlowSource } from '../app/candle-view';
import { pickOf, withPick, type ChartPick, type PeriodPref } from '../app/chart-pick';
import { localToday } from '../../shared/dates';
import { headPeriods, periodPnl, type Flow } from '../app/pnl';
import { noTxnsText } from '../app/growth';
import { Empty } from './Empty';
import { roomHeight } from '../app/fit';
import { t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { CandleChart } from './CandleChart';
import { ChartControls } from './ChartControls';
import { shortUsd, usd } from '../app/format';
import { LineChart } from './LineChart';
import { Pills } from './Pills';
import { ChangeRow } from './BalanceHead';
import { GainLoss } from './GainLoss';
import { useBoxHeight } from './useBoxHeight';
import { usePrefs } from './useStore';

// the name of a P&L line: the period itself, All as "All-time" (owner 2026-11-30: "instead of All-time gain -> All-time";
// Fidelity's "1Y balance change" went with the balance change)
const pnlText = (p: Period, short = false): string => (p === 'All' ? t('All-time') : periodLabel(p, short));
// how the percent of a P&L line is worked out (architect review FIN2): Fidelity's own numbers carry no dated flows, so
// their percent is the simple one; our estimate from the history weighs every flow by the days it was in
const pnlHint = (fidelity: boolean): string => (fidelity
  ? t('Fidelity\'s own P&L; % simple: the gain over the start plus the money put in')
  : t('% Modified Dietz: the gain over the start plus each deposit or withdrawal weighed by the days it was in'));
/** the P&L of a period: the gain with the money put in or taken out during it set aside (shared/history.ts periodGain) */
export type Flows = readonly Flow[];

// the pref that holds a page's period: Fidelity Summary and ADP Summary each keep their own (owner 2026-11-30); it also
// keys the page's Line | Candles pick (app/chart-pick.ts)
export type { PeriodPref };

/**
 * The P&L lines under the balance, rows of the card's Today table (owner 2026-11-24: aligned with Today): All, YTD and the
 * chosen period, the longest first, Today under them (app/pnl.ts headPeriods, owner 2026-12-09)
 */
// `exact`: the site's own P&L of a period when it has one (Fidelity's investment results), else the estimate from the flows
export type Exact = (p: Period) => { change: number; pct: number | null } | null;
// `read`: false when the money in and out is not known (app/growth.ts flowsRead): the lines that need it are left out and
// one line says what is missing
export function PnlRows({ series, of = 'period', flows, exact, read = true }: { series: Point[]; of?: PeriodPref; flows: Flows; exact?: Exact; read?: boolean }) {
  const pr = usePrefs(of);
  const chosen = shownPeriod(series, pr[of]);
  const lines = headPeriods(chosen, periodsFor(series)).map((p) => ({ p, ch: periodPnl(series, flows, p, exact, read) }));
  return (
    <>
      {lines.map(({ p, ch }) => (ch && !('missing' in ch) ? <ChangeRow key={p} usd={ch.change} pct={ch.pct} text={pnlText(p, true)} period={p === chosen} hint={pnlHint(ch.own)} /> : null))}
      {lines.some(({ ch }) => ch && 'missing' in ch) && <tr><td colSpan={3}><Empty text={noTxnsText()} name="pnl" /></td></tr>}
    </>
  );
}

// The value of the chosen accounts over a period (Fidelity's own daily values), the period chips under it. `big` is the
// zoomed copy (the card's ⤢, top right like on every card): taller, with every period.
// The line above the zoomed chart is the chosen period's P&L, the money put in or taken out set aside; the card shows
// the P&L lines under the balance (PnlRows)
// `tall`: the chart's own height in pixels when its card fills the page (ADP Summary on a wide screen)
/** the chart's height on a card */
export const CARD_CHART_HEIGHT = 180;
/** the zoomed chart's height before its box is measured */
const BIG_CHART_FALLBACK = 480;

/** a unit price on the value lines and in the tooltip: 2 decimals, no dollar sign */
const unit = (v: number): string => v.toFixed(2);

// `sources`: the sources of the scope, each with its own points and money in and out (the Combined page passes Fidelity
// and the 401k); without it the series is one source named `source`. They decide which candle intervals are honest and
// take the money out of the Return candles (app/candle-view.ts). `today`: the owner's date, the candle of today's bucket is
// live. `progress`: how far the daily 401k table is, said by a W or M pill the 401k keeps off
// Zoom and pan (phase 4): both views get the whole series and start at the chosen period; the zoom's span of dates is
// kept here, one for the card and one for its ⤢ copy, never saved; ↺, a double click, a period pill and a new `scope`
// (the card's title: All accounts, a group, the accounts chosen) bring the period back. Line <-> Candles and an interval
// change keep the span (it is dates)
export function BalanceChart({ series, big, empty, of = 'period', flows, exact, tall, sources, source = 'Fidelity', today = localToday(), progress, scope = '', read = true }: {
  series: Point[]; big?: boolean; empty?: string; of?: PeriodPref; flows: Flows; exact?: Exact; tall?: number;
  sources?: readonly FlowSource[]; source?: string; today?: string; progress?: DaysProgress | null; scope?: string; read?: boolean;
}) {
  const pr = usePrefs('balanceChart', of);
  const room = useRef<HTMLDivElement>(null);
  // only the periods the series covers, then All; a chosen period the series does not cover draws All
  const period = shownPeriod(series, pr[of]);
  const slice = periodSlice(series, period);
  const pnl = periodPnl(series, flows, period, exact, read);
  const ch = pnl && !('missing' in pnl) ? pnl : null;
  const text = pnlText(period);
  const up = (ch?.change ?? 0) >= 0;
  // Line or Candles (owner 2026-12-07): the page's own pick, what the scope's data allows, the candles of the period
  const pick = pickOf(pr.balanceChart, of);
  const srcs = useMemo((): readonly FlowSource[] => sources ?? [{ id: source, points: series, flows }], [sources, source, series, flows]);
  const state = useMemo(() => candleState(srcs, pick, today), [srcs, pick.view, pick.interval, today]);
  const candles = useMemo(() => (state.view === 'candles' && state.interval ? buildCandles(series, srcs, pick.mode, state.interval, today) : []), [state.view, state.interval, series, srcs, pick.mode, today]);
  const candleFrom = periodStart(candles, period === 'All' ? null : slice[0]?.date ?? null);
  // the zoom: back to the period when the period or the scope changes (the other copy may have changed the period)
  const [span, setSpan] = useState<Span | null>(null);
  const reset = `${period}|${scope}`;
  const [seen, setSeen] = useState(reset);
  if (seen !== reset) { setSeen(reset); setSpan(null); }
  // the words at the candle floor: the next longer interval the scope can draw, when there is one
  const longer = state.interval ? CANDLE_INTERVALS.slice(CANDLE_INTERVALS.indexOf(state.interval) + 1).find((i) => drawable(state.support[i])) : undefined;
  // why some candles of the drawn interval hold one close (the 401k before its daily table is read)
  const note = state.interval && state.thin ? supportHint(state.thin, state.interval, progress) : undefined;
  const fitHint = !state.interval ? undefined : longer
    ? t('{interval} does not fit: pan or pick {longer}', { interval: state.interval, longer })
    : t('{interval} does not fit: pan', { interval: state.interval });
  // the line: the balance, or in % the return line (the unit price the Return candles are made of) against its first point
  // shown (owner 2026-12-08, answer 1a)
  const line = useMemo(() => (pick.mode === 'return' ? candleLine(series, srcs, 'return') : series), [series, srcs, pick.mode]);
  const lineFrom = period === 'All' ? 0 : firstOnOrAfter(line, slice[0]?.date);
  const balances = useMemo(() => new Map(series.map((p) => [p.date, p.value] as [string, number])), [series]);
  const onPick = (change: Partial<ChartPick>) => setPrefs({ balanceChart: withPick(prefs.get().balanceChart, of, change) });
  // every period on the card and in the zoom, in an EdgeScrollRow: what does not fit scrolls sideways, the fading side
  // with ‹ › says more are there and the chosen period is brought into view (owner 2026-11-28)
  const chips = (
    <Pills items={periodsFor(series)} value={period} label={t('Period')}
      labelOf={(p) => (p === 'All' ? t('All') : periodLabel(p))} dense edges onChange={(p) => { setSpan(null); setPrefs({ [of]: p }); }}
      storeKey={`accounts.periods-scroll.${of}${big ? '.big' : ''}`} />
  );
  const head = ch ? <div className="text-sm"><GainLoss usd={ch.change} pct={ch.pct} /> <span className="text-muted" title={pnlHint(ch.own)}>{text}</span></div>
    : pnl && <Empty text={noTxnsText()} name="pnl-head" />;
  // the zoomed chart fills the full screen window (owner 2026-12-05: it was smaller than on its card): it takes the room
  // its box gets between the line above and the periods below (app/fit.ts roomHeight)
  const measured = useBoxHeight(room, !!big);
  const height = big ? roomHeight({ measured, fallback: BIG_CHART_FALLBACK }) : tall ?? CARD_CHART_HEIGHT;
  const balanceMode = pick.mode === 'balance';
  // the Return line and candles take the money in and out of the balance: without the transactions they are not drawn
  const noReturn = !read && !balanceMode;
  const chart = series.length < 2 || noReturn
    ? <div className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 px-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400" style={{ height }} data-chart-empty>{series.length < 2 ? empty ?? t('No balance history yet') : noTxnsText()}</div>
    : state.view === 'candles' && state.interval && candles.length
      ? <CandleChart candles={candles} interval={state.interval} note={note} from={candleFrom} span={span} onSpan={setSpan} plainWheel={!!big} fitHint={fitHint} height={height}
        format={balanceMode ? usd : unit} label={balanceMode ? shortUsd : unit} balanceAt={balanceMode ? undefined : (d) => balances.get(d) ?? null} />
      : <LineChart points={line} from={lineFrom} span={span} onSpan={setSpan} plainWheel={!!big} up={up} height={height}
        percent={!balanceMode} balanceAt={balanceMode ? undefined : (d) => balances.get(d) ?? null} />;
  return (
    <div className={`flex flex-col gap-2 ${big ? 'min-h-0 flex-1' : ''}`} data-balance-chart={big ? 'big' : 'card'}>
      {big && head}
      {/* Line | Candles, the interval and % | $ above the chart, the same in the card and in ⤢; always shown */}
      <ChartControls pick={pick} state={state} onPick={onPick} progress={progress} zoomed={span !== null} onReset={() => setSpan(null)} />
      {/* no history yet: the chart's place and the periods stay, so the card keeps its size (owner 2026-11-30: "we should
          see all the controls no matter if there are some elements or not ... so our plates will jump less") */}
      {/* the room clips sideways only: the crosshair's tooltip stands above the chart (ChartTip), over the line and the
          controls, and an overflow-hidden room cut it off in ⤢ */}
      {big ? <div ref={room} className="min-h-0 flex-1 overflow-x-clip" data-chart-room>{chart}</div> : chart}
      {chips}
    </div>
  );
}
