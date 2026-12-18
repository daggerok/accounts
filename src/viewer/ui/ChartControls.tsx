/// <reference lib="esnext" />
import { drawable, supportHint, type CandleState, type DaysProgress } from '../app/candle-view';
import { PICK_INTERVALS, type CandleInterval, type ChartPick } from '../app/chart-pick';
import { t } from '../app/i18n';
import { CandlesIcon, ICON_BUTTON, LineIcon, ResetIcon } from './icons';
import { GROUP_GAP, Pills } from './Pills';
import { Toggle } from './Toggle';

// The controls row of every Summary balance chart, in its card and in its ⤢ window (plan accounts-candles-plan, owner
// 2026-12-07): Line | Candles, the candle interval W M Q Y and % | $ (Return, the unit price with the money in and out
// taken out, or the raw Balance). Always shown (owner 2026-11-30: "we should see all the controls") and every one works
// (owner 2026-12-07: "I should be able to click on buttons if they are here"): in the Line view a click on an interval
// switches to the candles in that interval; % | $ changes the line itself and the view stays (owner 2026-12-08: "why when
// we switch % and $ we see candles?", answer 1a): % = the return line (the unit price, money in and out set aside) against
// its first point shown, $ = the balance. Only what cannot be drawn at all (under two candles) is dimmed, with
// the reason as its tooltip. The thumbs show what is drawn; the saved pick stays as it was (`onPick` changes it)
// `progress`: how far the daily 401k table is, the hint of W and M while it is read
// ↺ (phase 4, zoom and pan): back to the chosen period, off while the chart shows it (`zoomed` false); a double click on
// the chart and a period pill do the same
export function ChartControls({ pick, state, onPick, progress, zoomed, onReset }: { pick: ChartPick; state: CandleState; onPick: (change: Partial<ChartPick>) => void; progress?: DaysProgress | null; zoomed: boolean; onReset: () => void }) {
  const intervalOff = (v: CandleInterval): string | null => (drawable(state.support[v]) ? null : supportHint(state.support[v], v, progress));
  return (
    <div className={`flex flex-wrap items-center justify-between ${GROUP_GAP}`} data-chart-controls>
      <Toggle value={state.view} label={t('Chart view')}
        a={{ value: 'line', text: <LineIcon />, title: t('Line chart') }} b={{ value: 'candles', text: <CandlesIcon />, title: t('Candles') }}
        disabled={!!state.off} hint={state.off ? supportHint(state.off.support, state.off.interval, progress) : undefined}
        onChange={(view) => onPick({ view })} />
      <Pills items={PICK_INTERVALS} value={(state.interval ?? pick.interval) as CandleInterval} label={t('Interval')} labelOf={(v) => v} dense
        disabledOf={intervalOff} onChange={(interval) => onPick({ interval, view: 'candles' })} />
      {/* % | $ and ↺ as one group: the row stays one line on a 375 px phone (the ↺ drawing without its side padding, its
          hit area kept) */}
      <span className="flex items-center gap-2">
        <Toggle value={pick.mode} label={t('Return or balance')}
          a={{ value: 'return', text: '%', title: t('Return: a unit price from 100, the money put in and taken out set aside') }} b={{ value: 'balance', text: '$', title: t('Balance in dollars') }}
          disabled={!!state.off} hint={state.off ? supportHint(state.off.support, state.off.interval, progress) : undefined}
          onChange={(mode) => onPick({ mode })} />
        <button type="button" className={`${ICON_BUTTON} -mx-1`} disabled={!zoomed} onClick={onReset} title={t('Reset zoom (0 or Home). Keys in ⤢: + - zoom, arrows move, End latest day')} aria-label={t('Reset zoom')} data-zoom-reset><ResetIcon /></button>
      </span>
    </div>
  );
}
