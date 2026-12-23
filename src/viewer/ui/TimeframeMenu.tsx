import { DEFAULT_FRAME, FIXED_FRAMES, frameRange, previousYears, type ClosedFrame } from '../app/closed-trader';
import { siteDate } from '../app/format';
import { t } from '../app/i18n';
import { DateRangeForm } from './DateRangeForm';
import { DropMenu } from './DropMenu';
import { CheckIcon, CloseIcon } from './icons';

// The Timeframe dropdown of Trader+ Closed Positions: the button with the chosen words, a panel with Today, Last business
// day, This month, Last 31 days, YTD, the five years before, Custom timeframe with its From and To and a green Done, a
// close X; with a frame other than the default a round clear button stands beside it (owner 2026-12-19: "like screen X")
const FIXED_WORDS = (f: string): string => (f === 'today' ? t('Today') : f === 'lastBusinessDay' ? t('Last business day') : f === 'month' ? t('This month') : f === 'last31' ? t('Last 31 days') : t('YTD'));

/** the words of a frame on the button */
export function frameWords(frame: ClosedFrame, from: string, to: string, today: string): string {
  if (frame.startsWith('year:')) return frame.slice(5);
  if (frame === 'custom') { const r = frameRange(frame, today, from, to); return `${siteDate(r.from)} - ${siteDate(r.to)}`; }
  return FIXED_WORDS(frame);
}

export function TimeframeMenu({ frame, from, to, today, onFrame, onRange }: {
  frame: ClosedFrame; from: string; to: string; today: string; onFrame: (f: ClosedFrame) => void; onRange: (from: string, to: string) => void;
}) {
  const range = frameRange('custom', today, from, to);
  const row = (f: ClosedFrame, words: string, close: () => void) => (
    <button key={f} type="button" role="menuitemradio" aria-checked={frame === f} data-frame={f} onClick={() => { onFrame(f); close(); }}
      className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-700 ${frame === f ? 'bg-slate-100 dark:bg-slate-700' : ''}`}>
      <span>{words}</span>{frame === f && <span className="h-3.5 w-3.5 text-brand"><CheckIcon /></span>}
    </button>
  );
  // a quiet X beside the words while the frame is not the default
  const clear = frame !== DEFAULT_FRAME && (
    <button type="button" className="grid h-5 w-5 place-items-center rounded text-muted hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white" title={t('Back to YTD')} aria-label={t('Back to YTD')} onClick={() => onFrame(DEFAULT_FRAME)} data-timeframe-clear>
      <span className="h-3 w-3"><CloseIcon /></span>
    </button>
  );
  return (
    <DropMenu words={frameWords(frame, from, to, today)} on={frame !== DEFAULT_FRAME} kind="menu" title={t('Timeframe')} extra={clear} data-timeframe button={{ 'data-timeframe-button': true }} panel={{ 'data-timeframe-panel': true }}>
      {(close) => (
        <>
          {FIXED_FRAMES.map((f) => row(f, FIXED_WORDS(f), close))}
          {previousYears(today).map((y) => row(`year:${y}`, y, close))}
          {row('custom', t('Custom timeframe'), close)}
          <DateRangeForm from={range.from} to={range.to} mark="custom" onDone={(a, b) => { onRange(a, b); close(); }} />
        </>
      )}
    </DropMenu>
  );
}
