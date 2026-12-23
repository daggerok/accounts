/// <reference lib="esnext" />
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { foldRoom, type FoldSide } from '../app/fold-room';
import { t } from '../app/i18n';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import { Z } from './layers';
import { pillClass, roundClass } from './Pills';
import { PHONE_QUERY, useMedia } from './useMedia';
import { useOutsidePress } from './useOutsidePress';

// A group of pills that a phone folds into one chip (owner 2026-12-22: "expands/collaps to the right/left menues ... so we
// will save some space in mobile view"): the chip says the current choice, a tap slides the group out sideways over its
// line (index.css .fold-strip), nothing in the card moves. From sm up the group is drawn in place, as if this was not here
// `side`: where the strip opens to; `summary`: the choice in words, always on the chip; `hint`: the whole of it when
// `summary` is shortened; `closeOnPick`: a choice of one closes after a pick, a set of chips stays until its chevron
const STRIP_PAD = 5; // the strip's p-1 and its border: its first pill lands on the chip

export function FoldPills({ name, label, summary, hint, icon, side, closeOnPick = false, children }: { name: string; label: string; summary: string; hint?: string; icon?: React.ReactNode; side: FoldSide; closeOnPick?: boolean; children: React.ReactNode }) {
  const phone = useMedia(PHONE_QUERY);
  const [open, setOpen] = useState(false);
  const [room, setRoom] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLButtonElement>(null);
  const id = useId();
  useOutsidePress([box], () => setOpen(false), phone && open);
  useLayoutEffect(() => {
    const c = open ? chip.current?.getBoundingClientRect() : undefined;
    if (!c) return;
    const card = box.current?.closest<HTMLElement>('[data-card]') ?? null;
    const r = card?.getBoundingClientRect();
    const cs = card ? getComputedStyle(card) : null;
    const inner = r && cs ? { left: r.left + (parseFloat(cs.paddingLeft) || 0), right: r.right - (parseFloat(cs.paddingRight) || 0) } : { left: 16, right: (window.innerWidth || document.documentElement.clientWidth) - 16 };
    setRoom(foldRoom(side, c, inner));
  }, [open, side]);
  if (!phone) return <>{children}</>;
  const shut = (): void => { setOpen(false); chip.current?.focus(); };
  const words = `${label}: ${hint ?? summary}`;
  return (
    <div ref={box} className="relative flex-none" data-fold-pills={name} onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); shut(); } }}>
      <button ref={chip} type="button" className={`${pillClass(false)} flex items-center gap-1`} aria-expanded={open} aria-controls={id} aria-label={words} title={words} onClick={() => setOpen((v) => !v)} data-fold-chip>
        {side === 'left' && <span className="-ml-1 opacity-60"><ChevronLeftIcon /></span>}
        {icon}
        <span data-fold-summary>{summary}</span>
        {side === 'right' && <span className="-mr-1 opacity-60"><ChevronRightIcon /></span>}
      </button>
      <div id={id} role="group" aria-label={label} inert={!open} data-fold-strip data-side={side} data-open={open ? 'yes' : 'no'} style={room > 0 ? { maxWidth: room + STRIP_PAD } : undefined}
        className={`fold-strip absolute -top-[5px] ${side === 'right' ? '-left-[5px]' : '-right-[5px] justify-end'} ${Z.over} flex w-max flex-wrap items-center gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-600 dark:bg-slate-800`}
        onClick={(e) => { if (closeOnPick && (e.target as HTMLElement).closest('button')) shut(); }}>
        {children}
        {!closeOnPick && <button type="button" className={`${roundClass(false)} !h-5 !w-5`} title={t('Close')} aria-label={t('Close')} onClick={shut} data-fold-close>{side === 'right' ? <ChevronLeftIcon /> : <ChevronRightIcon />}</button>}
      </div>
    </div>
  );
}
