import { useRef } from 'react';
import { periodGain, periodsFor, shownPeriod, periodLabel, periodSlice, type Period, type Point } from '../../shared/history';
import { headPeriods, type Flow } from '../app/pnl';
import { roomHeight } from '../app/fit';
import { t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { LineChart } from './LineChart';
import { Pills } from './Pills';
import { ChangeRow } from './BalanceHead';
import { GainLoss } from './GainLoss';
import { useBoxHeight } from './useBoxHeight';
import { useStore } from './useStore';

// the name of a P&L line: the period itself, All as "All-time" (owner 2026-11-30: "instead of All-time gain -> All-time";
// Fidelity's "1Y balance change" went with the balance change)
const pnlText = (p: Period, short = false): string => (p === 'All' ? t('All-time') : periodLabel(p, short));
/** the P&L of a period: the gain with the money put in or taken out during it set aside (shared/history.ts periodGain) */
export type Flows = readonly Flow[];

// the pref that holds a page's period: Fidelity Summary and ADP Summary each keep their own (owner 2026-11-30)
export type PeriodPref = 'period' | 'adpPeriod' | 'mixPeriod';

/**
 * The P&L lines under the balance, rows of the card's Today table (owner 2026-11-24: under Today, aligned): the chosen
 * period, then YTD and 1Y (app/pnl.ts headPeriods, owner 2026-11-30)
 */
// `exact`: the site's own P&L of a period when it has one (Fidelity's investment results), else the estimate from the flows
export type Exact = (p: Period) => { change: number; pct: number | null } | null;
export function PnlRows({ series, of = 'period', flows, exact }: { series: Point[]; of?: PeriodPref; flows: Flows; exact?: Exact }) {
  const pr = useStore(prefs);
  const chosen = shownPeriod(series, pr[of]);
  return (
    <>
      {headPeriods(chosen, periodsFor(series)).map((p) => {
        const ch = exact?.(p) ?? periodGain(series, flows, p);
        return ch ? <ChangeRow key={p} usd={ch.change} pct={ch.pct} text={pnlText(p, true)} period={p === chosen} /> : null;
      })}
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

export function BalanceChart({ series, big, empty, of = 'period', flows, exact, tall }: { series: Point[]; big?: boolean; empty?: string; of?: PeriodPref; flows: Flows; exact?: Exact; tall?: number }) {
  const pr = useStore(prefs);
  const room = useRef<HTMLDivElement>(null);
  // only the periods the series covers, then All; a chosen period the series does not cover draws All
  const period = shownPeriod(series, pr[of]);
  const slice = periodSlice(series, period);
  const ch = exact?.(period) ?? periodGain(series, flows, period);
  const text = pnlText(period);
  const up = (ch?.change ?? 0) >= 0;
  // every period on the card and in the zoom, in an EdgeScrollRow: what does not fit scrolls sideways, the fading side
  // with ‹ › says more are there and the chosen period is brought into view (owner 2026-11-28)
  const chips = (
    <Pills items={periodsFor(series)} value={period} label={t('Period')}
      labelOf={(p) => (p === 'All' ? t('All') : periodLabel(p))} dense edges onChange={(p) => setPrefs({ [of]: p })}
      storeKey={`accounts.periods-scroll.${of}${big ? '.big' : ''}`} />
  );
  const head = ch && <div className="text-sm"><GainLoss usd={ch.change} pct={ch.pct} /> <span className="text-slate-500 dark:text-slate-400">{text}</span></div>;
  // the zoomed chart fills the full screen window (owner 2026-12-05: it was smaller than on its card): it takes the room
  // its box gets between the line above and the periods below (app/fit.ts roomHeight)
  const measured = useBoxHeight(room, !!big);
  const height = big ? roomHeight({ measured, fallback: BIG_CHART_FALLBACK }) : tall ?? CARD_CHART_HEIGHT;
  const chart = series.length >= 2 ? <LineChart points={slice} up={up} height={height} />
    : <div className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400" style={{ height }} data-chart-empty>{empty ?? t('No balance history yet')}</div>;
  return (
    <div className={`flex flex-col gap-2 ${big ? 'min-h-0 flex-1' : ''}`} data-balance-chart={big ? 'big' : 'card'}>
      {big && head}
      {/* no history yet: the chart's place and the periods stay, so the card keeps its size (owner 2026-11-30: "we should
          see all the controls no matter if there are some elements or not ... so our plates will jump less") */}
      {big ? <div ref={room} className="min-h-0 flex-1 overflow-hidden" data-chart-room>{chart}</div> : chart}
      {chips}
    </div>
  );
}
