/// <reference lib="esnext" />
import { useEffect, useRef, useState } from 'react';
import { t } from '../app/i18n';
import { CloseIcon, ICON_BUTTON, SearchIcon } from './icons';

// The small loop after the title of the 🔍 panel (owner 2026-12-18): a press turns it into an input for a quick search of the
// screen list; Esc or the ✕ in it brings the loop back and drops the query. The panel filters its rows by `query`.
export function ScreenSearch({ query, onQuery }: { query: string; onQuery: (q: string) => void }) {
  const [open, setOpen] = useState(query !== '');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  const close = () => { onQuery(''); setOpen(false); };
  if (!open) {
    return <button type="button" data-screen-search-open className={ICON_BUTTON} title={t('Search screens')} aria-label={t('Search screens')} onClick={() => setOpen(true)}><SearchIcon /></button>;
  }
  return (
    <span className="flex min-w-0 items-center gap-1">
      <input ref={input} type="search" value={query} onChange={(e) => onQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}
        placeholder={t('Search screens…')} aria-label={t('Search screens')} autoComplete="off" spellCheck={false} data-screen-search
        className="tap-text h-8 w-44 min-w-0 rounded-md border border-slate-300 bg-white px-2 text-sm focus:border-brand-strong focus:outline-none sm:w-56 dark:border-slate-600 dark:bg-slate-900" />
      <button type="button" className={ICON_BUTTON} title={t('Close search')} aria-label={t('Close search')} onClick={close}><CloseIcon /></button>
    </span>
  );
}
