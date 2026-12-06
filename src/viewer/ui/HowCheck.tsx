/// <reference lib="esnext" />
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../app/i18n';
import { tipSpot, type TipSpot } from '../app/tip-spot';

// Under each card of the Combined Summary (the scope tree plan, owner 2026-12-03: "mathematically everything should be
// correct"): a ✓ line, a check the page itself does on its numbers (the parts add up to the cent), and "How it is
// computed", the formula with the card's own numbers, folded

// the mark of a line and its text stand in two columns, the same in the ✓ line and in "How it is computed", so both texts
// start at one edge (owner 2026-12-06: "spacings inconsistent")
const LINE = 'flex items-baseline gap-1.5';
const MARK = 'w-3.5 flex-none'; // the ✓ starts at the left edge of the column, where the ring of the ? starts

/**
 * A check of the card's numbers: ✓ in the colour of the theme when it holds (owner 2026-12-06: "lets use color of the
 * color theme instead" of the green of a gain, which read as one more amount), ✗ and red when it does not
 */
export function CheckLine({ ok, text }: { ok: boolean; text: string }) {
  return (
    <p className={`${LINE} text-xs ${ok ? '' : 'loss'}`} style={ok ? { color: 'var(--brand)' } : undefined} data-check={ok ? 'ok' : 'fail'}>
      <span aria-hidden className={MARK}>{ok ? '✓' : '✗'}</span><span><span className="sr-only">{ok ? t('Check passed:') : t('Check failed:')} </span>{text}</span>
    </p>
  );
}

const TIP_W = 384;

/**
 * How a card's numbers are worked out: a ? in a ring and the words, and the formula in a tooltip over the page while the
 * pointer or the focus is on the line; the card keeps its size (owner 2026-12-06: "better to show tooltip on hover, not
 * change a size of the plate", "should be also animated": it fades in, index.css .how-tip). A tap or Enter toggles it,
 * Esc, a scroll or a resize closes it; the tooltip itself can be entered, to read or select it
 */
export function How({ children }: { children: ReactNode }) {
  const [spot, setSpot] = useState<TipSpot | null>(null);
  const line = useRef<HTMLButtonElement>(null);
  const leave = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const id = useId();
  const open = () => {
    clearTimeout(leave.current);
    const box = line.current?.getBoundingClientRect();
    if (box) setSpot(tipSpot({ anchor: box, width: Math.min(TIP_W, window.innerWidth - 16), view: { width: window.innerWidth, height: window.innerHeight } }));
  };
  const shut = () => { clearTimeout(leave.current); setSpot(null); };
  // a moment to move from the line into the tooltip
  const later = () => { clearTimeout(leave.current); leave.current = setTimeout(() => setSpot(null), 150); };
  useEffect(() => {
    if (!spot) return undefined;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') shut(); };
    window.addEventListener('keydown', key);
    window.addEventListener('scroll', shut, true);
    window.addEventListener('resize', shut);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('scroll', shut, true); window.removeEventListener('resize', shut); };
  }, [spot !== null]);
  useEffect(() => () => clearTimeout(leave.current), []);
  return (
    <div className="text-xs text-slate-500 dark:text-slate-400" data-how={spot ? 'open' : 'shut'}>
      <button ref={line} type="button" className={`${LINE} cursor-help select-none text-left hover:text-slate-700 dark:hover:text-slate-200`} aria-expanded={!!spot} aria-describedby={spot ? id : undefined}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') open(); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') later(); }} onFocus={open} onBlur={later} onClick={() => (spot ? shut() : open())}>
        <span aria-hidden className={`${MARK} self-center`} data-how-mark><span className={`grid size-3.5 place-items-center rounded-full border border-current text-[0.5625rem] font-semibold leading-none ${spot ? '!border-[var(--brand)] text-[var(--brand)]' : ''}`}>?</span></span>
        <span>{t('How it is computed')}</span>
      </button>
      {spot && createPortal(
        <div id={id} role="tooltip" className="how-tip fixed z-[70] flex flex-col gap-1.5 overflow-auto rounded-xl border border-slate-200 bg-white/90 px-4 py-3 text-xs text-slate-600 shadow-lg backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300 [&_b]:font-semibold [&_b]:text-slate-800 dark:[&_b]:text-slate-100"
          style={{ left: spot.left, top: spot.top, bottom: spot.bottom, maxHeight: spot.maxHeight, width: Math.min(TIP_W, window.innerWidth - 16) }} onPointerEnter={() => clearTimeout(leave.current)} onPointerLeave={later} data-how-tip>
          {children}
        </div>,
        line.current?.closest('[role="dialog"]') ?? document.body,
      )}
    </div>
  );
}
