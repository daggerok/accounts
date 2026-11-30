import { periodChange, periodGain, periodsFor, shownPeriod, periodLabel, periodSlice, type Period, type Point } from '../../shared/history';
import { t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { LineChart } from './LineChart';
import { Pills } from './Pills';
import { ChangeRow } from './BalanceHead';
import { GainLoss } from './GainLoss';
import { useStore } from './useStore';

// the words after the change: "3M balance change", "All-time balance change"
const changeText = (p: Period, short = false): string => (p === 'All' ? t('All-time balance change') : t('{period} balance change', { period: periodLabel(p, short) }));
// with the money put in set aside (the 401k): "3M gain", "All-time gain"
const gainText = (p: Period, short = false): string => (p === 'All' ? t('All-time gain') : t('{period} gain', { period: periodLabel(p, short) }));
/** a page's number for a period: the balance change, or, given the flows of money in and out (ADP), the gain without them */
export type Flows = readonly { date: string; net: number }[];
const periodResult = (series: Point[], period: Period, flows: Flows | undefined, short = false) =>
  (flows ? { ch: periodGain(series, flows, period), text: gainText(period, short) } : { ch: periodChange(series, period), text: changeText(period, short) });

// the pref that holds a page's period: Fidelity Summary and ADP Summary each keep their own (owner 2026-11-30)
export type PeriodPref = 'period' | 'adpPeriod';

/** the chosen period's balance change as a row of the card's Today table (owner 2026-11-24: under Today, aligned) */
export function PeriodChangeRow({ series, of = 'period', flows }: { series: Point[]; of?: PeriodPref; flows?: Flows }) {
  const pr = useStore(prefs);
  const period = shownPeriod(series, pr[of]);
  const { ch, text } = periodResult(series, period, flows, true);
  return ch ? <ChangeRow usd={ch.change} pct={ch.pct} text={text} period /> : null;
}

// The value of the chosen accounts over a period (Fidelity's own daily values), the period chips under it. `big` is the
// zoomed copy (the card's ⤢, top right like on every card): taller, with every period.
// The change is the balance change: deposits and withdrawals are in it, it is not a return
// `big` shows the change line above the chart; the card shows it under the balance (PeriodChangeRow)
export function BalanceChart({ series, big, empty, of = 'period', flows }: { series: Point[]; big?: boolean; empty?: string; of?: PeriodPref; flows?: Flows }) {
  const pr = useStore(prefs);
  // only the periods the series covers, then All; a chosen period the series does not cover draws All
  const period = shownPeriod(series, pr[of]);
  const slice = periodSlice(series, period);
  const { ch, text } = periodResult(series, period, flows);
  const up = (ch?.change ?? 0) >= 0;
  // every period on the card and in the zoom, in an EdgeScrollRow: what does not fit scrolls sideways, the fading side
  // with ‹ › says more are there and the chosen period is brought into view (owner 2026-11-28)
  const chips = (
    <Pills items={periodsFor(series)} value={period} label={t('Period')}
      labelOf={(p) => (p === 'All' ? t('All') : periodLabel(p))} dense edges onChange={(p) => setPrefs({ [of]: p })} />
  );
  const head = ch && <div className="text-sm"><GainLoss usd={ch.change} pct={ch.pct} /> <span className="text-slate-500 dark:text-slate-400">{text}</span></div>;
  const height = big ? Math.round(Math.min(560, (typeof window === 'undefined' ? 800 : window.innerHeight) * 0.6)) : 180;
  return (
    <div className="flex flex-col gap-2" data-balance-chart={big ? 'big' : 'card'}>
      {big && head}
      {/* no history yet: the chart's place and the periods stay, so the card keeps its size (owner 2026-11-30: "we should
          see all the controls no matter if there are some elements or not ... so our plates will jump less") */}
      {series.length >= 2 ? <LineChart points={slice} up={up} height={height} />
        : <div className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400" style={{ height }} data-chart-empty>{empty ?? t('No balance history yet')}</div>}
      {chips}
    </div>
  );
}
