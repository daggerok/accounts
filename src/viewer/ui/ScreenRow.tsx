/// <reference lib="esnext" />
import { useState } from 'react';
import { finePointer } from '../app/focus';
import { t } from '../app/i18n';
import { Check } from './Check';
import { roundClass } from './Pills';

// A filter of the list of ui/ScreenList.tsx (owner 2026-12-26: a click turns it on, a second click off, the list stays): a checkbox, a round chevron
// that slides its details open under it (`children`, on Positions the editor of ui/ScreenEditor.tsx, on the page /quality the formula, so a screen is
// never a black box), the name and what it does. A selected row is ticked and tinted in place, it never moves. `off`: it cannot
// join the selected ones, the hint says why; `enter`: the row Enter in the field toggles; `edited`: its numbers differ from the
// saved ones the hint names
export function ScreenRow({ id, name, hint, picked, off, enter, edited, body, onToggle, children }: { id: string; name: string; hint: string; picked: boolean; off: boolean; enter: boolean; edited: boolean; /** the id its `children` give their box */ body: string; onToggle: () => void; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false); // the details mount on the first open and stay, so closing can slide them up
  const fold = open ? t('Hide details') : t('Show details');
  const tint = picked ? 'bg-brand-soft' : enter ? 'bg-slate-100 dark:bg-slate-800/60' : off ? '' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40';
  return (
    <li data-screen={id}>
      {/* with a mouse the press does not take the cursor out of the field, so the next word can be typed at once */}
      <div data-pick={id} aria-disabled={off || undefined} className={`flex items-center gap-[var(--screen-gap)] px-[var(--panel-pad-x)] py-2 lg:py-1.5 ${off ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'} ${tint}`}
        onClick={() => { if (!off) onToggle(); }} onMouseDown={(e) => { if (finePointer()) e.preventDefault(); }}>
        <span className="flex w-7 flex-none justify-center"><Check bare checked={picked} disabled={off} label={name} onChange={onToggle} /></span>
        <button type="button" data-expand={id} className={roundClass(false)} aria-expanded={open} aria-controls={body} aria-label={fold} title={fold}
          onClick={(e) => { e.stopPropagation(); setSeen(true); setOpen(!open); }}>
          <svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true" className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}>
            <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="min-w-0 flex-1 lg:flex lg:items-baseline lg:gap-3">
          <div className="text-sm font-semibold lg:w-80 lg:flex-none lg:truncate"><span data-name>{name}</span>{edited && <span className="ml-2 text-xs font-normal text-muted" data-edited>{t('Edited')}</span>}</div>
          {/* cut to one line (two on a phone and a tablet) in the list, whole over the open details */}
          <div className={`min-w-0 text-xs text-muted ${open ? '' : 'line-clamp-2 lg:line-clamp-1'}`}>{hint}</div>
        </div>
        {enter && <span aria-hidden className="flex-none text-xs text-muted">↵</span>}
      </div>
      {/* 0fr -> 1fr slides the details down and up; closed, they are inert so Tab skips them */}
      <div className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`} inert={!open}>
        <div className="min-h-0 overflow-hidden">{seen && children}</div>
      </div>
    </li>
  );
}
