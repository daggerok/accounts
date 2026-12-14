/// <reference lib="esnext" />
import { useState } from 'react';
import { t } from '../app/i18n';
import { pillClass, pillStyle } from './Pills';

/** one line of a screen's details: what it sets, in words (Filters, Sort, Columns) */
export type ScreenDetail = { label: string; value: string };

// A ready screen in the 🔍 list (owner 2026-12-14: "a list of filters/screeners, then expand it to see details/configs"):
// the name and a one line hint, a pill that applies it (on while Positions shows it), and a chevron that opens its
// details under it. The details are what it sets on Positions, so a screen is never a black box
export function ScreenRow({ id, name, hint, details, applied, onApply }: { id: string; name: string; hint: string; details: ScreenDetail[]; applied: boolean; onApply: () => void }) {
  const [open, setOpen] = useState(false);
  const body = `screen-${id}-details`;
  return (
    <li data-screen={id} className="border-b border-slate-200 last:border-b-0 dark:border-slate-700/50">
      <div className="flex items-center gap-2 px-6 py-2">
        <button type="button" className="hit flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={open} aria-controls={body}
          title={open ? t('Hide details') : t('Show details')} onClick={() => setOpen(!open)}>
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" className={`flex-none text-muted transition-transform ${open ? 'rotate-90' : ''}`}>
            <path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="min-w-0"><span className="block truncate text-sm font-semibold">{name}</span><span className="block truncate text-xs text-muted">{hint}</span></span>
        </button>
        <button type="button" data-apply={id} aria-pressed={applied} className={pillClass(applied)} style={pillStyle(applied)} onClick={onApply}>{applied ? t('Applied') : t('Apply')}</button>
      </div>
      {open && (
        <dl id={body} className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 px-6 pb-3 pl-11 text-xs">
          {details.map((d) => <div key={d.label} className="contents"><dt className="text-muted">{d.label}</dt><dd>{d.value}</dd></div>)}
        </dl>
      )}
    </li>
  );
}
