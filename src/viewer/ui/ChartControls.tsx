/// <reference lib="esnext" />
import { CANDLE_INTERVALS, type Interval } from '../../shared/candles';
import { supportHint, type CandleState, type DaysProgress } from '../app/candle-view';
import type { CandleInterval, ChartPick } from '../app/chart-pick';
import { t } from '../app/i18n';
import { CandlesIcon, ICON_BUTTON, LineIcon, ResetIcon } from './icons';
import { GROUP_GAP, Pills } from './Pills';
import { Toggle } from './Toggle';

// The controls row of every Summary balance chart, in its card and in its ⤢ window (plan accounts-candles-plan, owner
// 2026-12-07): Line | Candles, the candle interval D W M Q Y and % | $ (Return, the unit price with the money in and out
// taken out, or the raw Balance). Always shown (owner 2026-11-30: "we should see all the controls"): what does not apply
// is dimmed with the reason as its tooltip. Candles is off when no interval is honest for the scope, an interval when its
// buckets hold too few values (app/candle-view.ts), D always (a day has one value); in the Line view the interval and the
// % | $ wait for the candles. The thumbs show what is drawn; the saved pick stays as it was (`onPick` changes it)
// `progress`: how far the daily 401k table is, the hint of W and M while it is read
// ↺ (phase 4, zoom and pan): back to the chosen period, off while the chart shows it (`zoomed` false); a double click on
// the chart and a period pill do the same
export function ChartControls({ pick, state, onPick, progress, zoomed, onReset }: { pick: ChartPick; state: CandleState; onPick: (change: Partial<ChartPick>) => void; progress?: DaysProgress | null; zoomed: boolean; onReset: () => void }) {
  const line = state.view === 'line';
  const intervalOff = (v: Interval): string | null => {
    if (line) return t('Intervals are for candles');
    return state.support[v].ok ? null : supportHint(state.support[v], v, progress);
  };
  return (
    <div className={`flex flex-wrap items-center justify-between ${GROUP_GAP}`} data-chart-controls>
      <Toggle value={state.view} label={t('Chart view')}
        a={{ value: 'line', text: <LineIcon />, title: t('Line chart') }} b={{ value: 'candles', text: <CandlesIcon />, title: t('Candles') }}
        disabled={!!state.off} hint={state.off ? supportHint(state.off.support, state.off.interval, progress) : undefined}
        onChange={(view) => onPick({ view })} />
      <Pills items={CANDLE_INTERVALS} value={state.interval ?? pick.interval} label={t('Interval')} labelOf={(v) => v} dense
        disabledOf={intervalOff} onChange={(v) => { if (v !== 'D') onPick({ interval: v as CandleInterval }); }} />
      {/* % | $ and ↺ as one group: the row stays one line on a 375 px phone (the ↺ drawing without its side padding, its
          hit area kept) */}
      <span className="flex items-center gap-2">
        <Toggle value={pick.mode} label={t('Return or balance')}
          a={{ value: 'return', text: '%', title: t('Return: a unit price from 100, the money put in and taken out set aside') }} b={{ value: 'balance', text: '$', title: t('Balance in dollars') }}
          disabled={line} hint={t('Return and Balance are for candles')}
          onChange={(mode) => onPick({ mode })} />
        <button type="button" className={`${ICON_BUTTON} -mx-1`} disabled={!zoomed} onClick={onReset} title={t('Reset zoom')} aria-label={t('Reset zoom')} data-zoom-reset><ResetIcon /></button>
      </span>
    </div>
  );
}
