/// <reference lib="esnext" />
import { useState } from 'react';
import { t } from '../app/i18n';
import { pillStyle } from './Pills';

// A ready screen in the 🔍 list (owner 2026-12-14: "a list of filters/screeners, then expand it to see details/configs"):
// the name and a one line hint, a round run icon before the name that applies it (filled while Positions shows it) and a chevron v after
// the name that slides its details open under it (`children`, the editor of ui/ScreenEditor.tsx): what it sets on Positions, so a screen is never a black box
export function ScreenRow({ id, name, hint, applied, onApply, children }: { id: string; name: string; hint: string; applied: boolean; onApply: () => void; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false); // the details mount on the first open and stay, so closing can slide them up
  const body = `screen-${id}-details`; // the id the editor gives its box
  return (
    <li data-screen={id} className="border-b border-slate-200 last:border-b-0 dark:border-slate-700/50">
      <div className="flex items-center gap-2 px-[var(--panel-pad-x)] py-2">
        <button type="button" data-apply={id} aria-pressed={applied} aria-label={applied ? t('Applied') : t('Apply')} title={applied ? t('Applied') : t('Apply')}
          className={`hit flex h-7 w-7 flex-none items-center justify-center rounded-full transition-colors ${applied ? 'text-white dark:text-slate-900' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}`}
          style={pillStyle(applied)} onClick={onApply}>
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 1.5v9l7-4.5z" fill="currentColor" /></svg>
        </button>
        <button type="button" className="hit flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={open} aria-controls={body}
          title={open ? t('Hide details') : t('Show details')} onClick={() => { setSeen(true); setOpen(!open); }}>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{name}</span><span className="block truncate text-xs text-muted">{hint}</span></span>
          {/* a round button like the run icon, so the chevron is seen at once (owner 2026-12-15: "i cannot see any arrow down"); it turns up while open */}
          <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" aria-hidden="true">
            <svg viewBox="0 0 12 12" width="14" height="14" className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}>
              <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </button>
      </div>
      {/* 0fr -> 1fr slides the details down and up; closed, they are inert so Tab skips them */}
      <div className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`} inert={!open}>
        <div className="min-h-0 overflow-hidden">{seen && children}</div>
      </div>
    </li>
  );
}
