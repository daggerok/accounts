/// <reference lib="esnext" />
import { useRef, useState } from 'react';
import { t } from '../app/i18n';
import { CloseIcon, ICON_BUTTON, SearchIcon } from './icons';

// The small loop after the title of the 🔍 panel (owner 2026-12-18): a press turns it into an input for a quick search of the
// screen list, the box grows to the right out of the loop and shrinks back into it (200 ms, none with reduced motion); Esc or the
// ✕ in it brings the loop back and drops the query. The panel filters its rows by `query`.
export function ScreenSearch({ query, onQuery }: { query: string; onQuery: (q: string) => void }) {
  const [open, setOpen] = useState(query !== '');
  const input = useRef<HTMLInputElement>(null);
  const show = () => { setOpen(true); input.current?.focus(); };
  const close = () => { onQuery(''); setOpen(false); input.current?.blur(); };
  return (
    <span data-screen-search-box={open ? 'open' : 'closed'}
      className={`flex min-w-0 items-center rounded-md border px-1 transition-colors duration-200 motion-reduce:transition-none ${open ? 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900' : 'border-transparent'}`}>
      <button type="button" data-screen-search-open className={ICON_BUTTON} title={t('Search screens')} aria-label={t('Search screens')} aria-expanded={open} onClick={show}><SearchIcon /></button>
      <span aria-hidden={!open} className={`flex min-w-0 items-center overflow-hidden transition-[max-width,opacity] duration-200 ease-out motion-reduce:transition-none ${open ? 'max-w-64 opacity-100' : 'pointer-events-none max-w-0 opacity-0'}`}>
        <input ref={input} type="search" value={query} tabIndex={open ? 0 : -1} onChange={(e) => onQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}
          placeholder={t('Search screens…')} aria-label={t('Search screens')} autoComplete="off" spellCheck={false} data-screen-search
          className="tap-text h-8 w-44 min-w-0 bg-transparent px-2 text-sm focus:outline-none sm:w-56" />
        <button type="button" tabIndex={open ? 0 : -1} className={ICON_BUTTON} title={t('Close search')} aria-label={t('Close search')} onClick={close}><CloseIcon /></button>
      </span>
    </span>
  );
}
