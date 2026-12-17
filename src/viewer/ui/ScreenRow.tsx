/// <reference lib="esnext" />
import { useState } from 'react';
import { t } from '../app/i18n';
import { pillStyle, roundClass } from './Pills';

// A ready screen in the 🔍 list (owner 2026-12-14: "a list of filters/screeners, then expand it to see details/configs"):
// the name and a one line hint, a round run icon before the name that applies it (filled while Positions shows it) and a round chevron v right after the run icon
// that slides its details open under it (a click on the name does the same) (`children`, the editor of ui/ScreenEditor.tsx): what it sets on Positions, so a screen is never a black box
export function ScreenRow({ id, name, hint, applied, onApply, children }: { id: string; name: string; hint: string; applied: boolean; onApply: () => void; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false); // the details mount on the first open and stay, so closing can slide them up
  const body = `screen-${id}-details`; // the id the editor gives its box
  const toggle = () => { setSeen(true); setOpen(!open); };
  return (
    <li data-screen={id} className="border-b border-slate-200 last:border-b-0 dark:border-slate-700/50">
      <div className="flex items-center gap-[var(--screen-gap)] px-[var(--panel-pad-x)] py-2">
        <button type="button" data-apply={id} aria-pressed={applied} aria-label={applied ? t('Applied') : t('Apply')} title={applied ? t('Applied') : t('Apply')}
          className={roundClass(applied)} style={pillStyle(applied)} onClick={onApply}>
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 1.5v9l7-4.5z" fill="currentColor" /></svg>
        </button>
        {/* all clicks on the left (owner 2026-12-15: "all click we must do primararly on left"): the chevron is its own round button right after the run icon and turns up while open */}
        <button type="button" data-expand={id} className={roundClass(false)} aria-expanded={open} aria-controls={body}
          aria-label={open ? t('Hide details') : t('Show details')} title={open ? t('Hide details') : t('Show details')} onClick={toggle}>
          <svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true" className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}>
            <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="min-w-0 flex-1 cursor-pointer" onClick={toggle}>
          <span className="block truncate text-sm font-semibold">{name}</span><span className="block truncate text-xs text-muted">{hint}</span>
        </div>
      </div>
      {/* 0fr -> 1fr slides the details down and up; closed, they are inert so Tab skips them */}
      <div className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`} inert={!open}>
        <div className="min-h-0 overflow-hidden">{seen && children}</div>
      </div>
    </li>
  );
}
