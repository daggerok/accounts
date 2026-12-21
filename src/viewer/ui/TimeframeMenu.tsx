import { useRef, useState } from 'react';
import { DEFAULT_FRAME, FIXED_FRAMES, frameRange, previousYears, type ClosedFrame } from '../app/closed-trader';
import { siteDate } from '../app/format';
import { t } from '../app/i18n';
import { CheckIcon, ChevronDownIcon, CloseIcon } from './icons';
import { Z } from './layers';
import { useOutsidePress } from './useOutsidePress';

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
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const range = frameRange('custom', today, from, to);
  const [a, setA] = useState(range.from);
  const [b, setB] = useState(range.to);
  useOutsidePress([box], () => setOpen(false), open, 'mouse');
  const pick = (f: ClosedFrame): void => { onFrame(f); setOpen(false); };
  const row = (f: ClosedFrame, words: string) => (
    <button key={f} type="button" role="menuitemradio" aria-checked={frame === f} data-frame={f} onClick={() => pick(f)}
      className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-700 ${frame === f ? 'bg-slate-100 dark:bg-slate-700' : ''}`}>
      <span>{words}</span>{frame === f && <span className="h-3.5 w-3.5 text-brand"><CheckIcon /></span>}
    </button>
  );
  return (
    <div ref={box} className="relative" data-timeframe onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); } }}>
      {/* one pill, the height of the search box beside it (h-7): the words, a quiet X off the default frame, and a chevron that
          only turns when the list opens, so the pill keeps its width open or closed and the three parts sit on one line (owner 2026-12-21) */}
      <div className={`flex h-7 items-center gap-1 rounded-md border pl-2.5 pr-1 text-xs ${frame === DEFAULT_FRAME ? 'border-slate-300 dark:border-slate-600' : 'border-brand'}`} data-timeframe-pill>
        <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} data-timeframe-button
          className="flex h-full items-center gap-1 whitespace-nowrap">
          {frameWords(frame, from, to, today)}
          <span className={`h-3.5 w-3.5 text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden><ChevronDownIcon /></span>
        </button>
        {frame !== DEFAULT_FRAME && (
          <button type="button" className="grid h-5 w-5 place-items-center rounded text-muted hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white" title={t('Back to YTD')} aria-label={t('Back to YTD')} onClick={() => pick(DEFAULT_FRAME)} data-timeframe-clear>
            <span className="h-3 w-3"><CloseIcon /></span>
          </button>
        )}
      </div>
      {open && (
        <div role="menu" className={`absolute left-0 top-full ${Z.over} mt-1 w-52 rounded-lg border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-600 dark:bg-slate-800`} data-timeframe-panel>
          <div className="mb-1 flex items-center justify-between px-1 text-xs font-medium">
            <span>{t('Timeframe')}</span>
            <button type="button" className="h-4 w-4 text-muted hover:text-slate-900 dark:hover:text-white" title={t('Close')} aria-label={t('Close')} onClick={() => setOpen(false)}><CloseIcon /></button>
          </div>
          {FIXED_FRAMES.map((f) => row(f, FIXED_WORDS(f)))}
          {previousYears(today).map((y) => row(`year:${y}`, y))}
          {row('custom', t('Custom timeframe'))}
          <div className="mt-1 grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1 px-1 text-xs">
            <label htmlFor="closed-from">{t('From')}</label>
            <input id="closed-from" type="date" value={a} max={b} onChange={(e) => setA(e.target.value)} className="tap-text rounded border border-slate-300 bg-white px-1 py-0.5 dark:border-slate-600 dark:bg-slate-900" data-custom-from />
            <label htmlFor="closed-to">{t('To')}</label>
            <input id="closed-to" type="date" value={b} min={a} onChange={(e) => setB(e.target.value)} className="tap-text rounded border border-slate-300 bg-white px-1 py-0.5 dark:border-slate-600 dark:bg-slate-900" data-custom-to />
          </div>
          <button type="button" className="mt-2 w-full rounded-md bg-brand py-1 text-xs font-medium text-white dark:text-slate-900" onClick={() => { onRange(a, b); setOpen(false); }} data-custom-done>{t('Done')}</button>
        </div>
      )}
    </div>
  );
}
