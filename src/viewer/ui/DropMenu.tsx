/// <reference lib="esnext" />
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '../app/i18n';
import { ChevronDownIcon, CloseIcon } from './icons';
import { Z } from './layers';
import { useOutsidePress } from './useOutsidePress';

// A pill that opens a small panel over the page (rules/reusable-components.md): the Timeframe of Closed and the Dates of
// the Growth analytics lines. The panel floats, so opening it moves nothing on the card. A press outside, Esc and its ✕
// close it; the keys then stand on the pill again

type Data = { [k: `data-${string}`]: string | boolean | undefined };
/** the pill's height and shape are those of the search box beside the Timeframe */
export function DropMenu({ words, on, kind, title, button, panel, width = 'w-52', extra, hint, children, ...data }: {
  words: ReactNode;
  /** the choice behind the pill is in use: the border in the brand colour */
  on: boolean;
  kind: 'menu' | 'dialog';
  /** the head of the panel */
  title: string;
  /** the marks of the button and of the panel for the tests */
  button: Data;
  panel: Data;
  width?: string;
  /** a second small button inside the pill, right of the words */
  extra?: ReactNode;
  /** the tooltip of the pill */
  hint?: string;
  children: (close: () => void) => ReactNode;
} & Data) {
  const [open, setOpen] = useState(false);
  const [right, setRight] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  useOutsidePress([box], () => setOpen(false), open, 'mouse');
  // from the pill's left edge, or to its right one where the window ends sooner (a phone)
  useLayoutEffect(() => {
    if (!open || !box.current || !sheet.current) return;
    setRight(box.current.getBoundingClientRect().left + sheet.current.offsetWidth > document.documentElement.clientWidth - 8);
  }, [open]);
  const close = (): void => { setOpen(false); pill.current?.focus(); };
  return (
    <div ref={box} className="relative" {...data} onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); close(); } }}>
      {/* one pill: the words, an extra button, and a chevron that only turns when the panel opens, so the pill keeps its
          width open or closed (owner 2026-12-21) */}
      <div className={`flex h-7 items-center gap-1 rounded-md border pl-2.5 pr-1 text-xs ${on ? 'border-brand' : 'border-slate-300 dark:border-slate-600'}`} data-drop-pill>
        <button ref={pill} type="button" aria-haspopup={kind} aria-expanded={open} title={hint} onClick={() => setOpen((v) => !v)} className="flex h-full items-center gap-1 whitespace-nowrap" {...button}>
          {words}
          <span className={`h-3.5 w-3.5 text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden><ChevronDownIcon /></span>
        </button>
        {extra}
      </div>
      {open && (
        <div ref={sheet} role={kind} aria-label={title} className={`absolute ${right ? 'right-0' : 'left-0'} top-full ${Z.over} mt-1 ${width} rounded-lg border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-600 dark:bg-slate-800`} data-drop-panel {...panel}>
          <div className="mb-1 flex items-center justify-between px-1 text-xs font-medium">
            <span>{title}</span>
            <button type="button" className="h-4 w-4 text-muted hover:text-slate-900 dark:hover:text-white" title={t('Close')} aria-label={t('Close')} onClick={close}><CloseIcon /></button>
          </div>
          {children(close)}
        </div>
      )}
    </div>
  );
}
