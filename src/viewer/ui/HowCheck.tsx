/// <reference lib="esnext" />
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { t } from '../app/i18n';
import { Tip } from './Tip';

// Under each card of the Combined Summary (the scope tree plan, owner 2026-12-03: "mathematically everything should be
// correct"): a ✓ line, a check the page itself does on its numbers (the parts add up to the cent), and the ? of the card's
// head, the formula with the card's own numbers

/**
 * A check of the card's numbers: ✓ in the colour of the theme when it holds (owner 2026-12-06: "lets use color of the
 * color theme instead" of the green of a gain, which read as one more amount), ✗ and red when it does not
 */
export function CheckLine({ ok, text }: { ok: boolean; text: string }) {
  return (
    <p className={`flex items-baseline gap-1.5 text-xs ${ok ? '' : 'loss'}`} style={ok ? { color: 'var(--brand)' } : undefined} data-check={ok ? 'ok' : 'fail'}>
      <span aria-hidden className="w-3.5 flex-none">{ok ? '✓' : '✗'}</span><span><span className="sr-only">{ok ? t('Check passed:') : t('Check failed:')} </span>{text}</span>
    </p>
  );
}

const TIP_W = 384;

/**
 * How a card's numbers are worked out: a ? in a ring at the top right of the card, before ⤢ (owner 2026-12-24: "text is not
 * needed and ? icon move to the top right on that card"; Card draws it from its `how`), and the formula in a tooltip over
 * the page while the pointer or the focus is on it; the card keeps its size (owner 2026-12-06: "better to show tooltip on hover, not
 * change a size of the plate", "should be also animated": it fades in, index.css .how-tip). A tap or Enter toggles it,
 * the focus opens it only while the keys walk the page, else the tap that focuses it would open and shut it at once. Esc, a scroll or a resize closes it; the tooltip itself can be entered, to read or select it
 */
export function How({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false);
  const line = useRef<HTMLButtonElement>(null);
  const leave = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const id = useId();
  const open = () => { clearTimeout(leave.current); setShown(true); };
  const shut = () => { clearTimeout(leave.current); setShown(false); };
  // a moment to move from the ? into the tooltip
  const later = () => { clearTimeout(leave.current); leave.current = setTimeout(() => setShown(false), 150); };
  useEffect(() => {
    if (!shown) return undefined;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') shut(); };
    window.addEventListener('keydown', key);
    window.addEventListener('scroll', shut, true);
    window.addEventListener('resize', shut);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('scroll', shut, true); window.removeEventListener('resize', shut); };
  }, [shown]);
  useEffect(() => () => clearTimeout(leave.current), []);
  return (
    <>
      <button ref={line} type="button" data-tips data-how={shown ? 'open' : 'shut'} className="hit [--hit-y:9px] -m-1 grid flex-none place-items-center p-1 text-slate-500 outline-none transition-colors hover:text-slate-900 keys-focus:text-brand dark:text-slate-400 dark:hover:text-white"
        aria-label={t('How it is computed')} aria-expanded={shown} aria-describedby={shown ? id : undefined}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') open(); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') later(); }} onFocus={() => { if (document.documentElement.hasAttribute('data-keys')) open(); }} onBlur={later} onClick={() => (shown ? shut() : open())}>
        <span aria-hidden className={`grid size-4 place-items-center rounded-full border border-current text-2xs font-semibold leading-none ${shown ? '!border-brand text-brand' : ''}`} data-how-mark>?</span>
      </button>
      {shown && (
        <Tip id={id} anchor={line.current} width={TIP_W} onPointerEnter={() => clearTimeout(leave.current)} onPointerLeave={later} data-how-tip>
          {children}
        </Tip>
      )}
    </>
  );
}
