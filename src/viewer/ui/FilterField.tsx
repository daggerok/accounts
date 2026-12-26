/// <reference lib="esnext" />
import { finePointer } from '../app/focus';
import { t } from '../app/i18n';
import { ChevronDownIcon, CloseIcon, ICON_BUTTON, SearchIcon } from './icons';

// The search field over a list of filters: typing or a click into it opens the list, the chevron at its end folds and opens it,
// ✕ clears the text. ↓ goes to the first row, Enter toggles the first match (a phone just puts its keyboard away), Esc clears
// the text first and only then is left to the panel, which closes. It knows nothing of the list it filters (`listId`)
export function FilterField({ query, onQuery, open, onOpen, listId, onEnter, onDown, field }: { query: string; onQuery: (q: string) => void; open: boolean; onOpen: (open: boolean) => void; listId: string; onEnter: () => void; onDown: () => void; field: React.RefObject<HTMLInputElement | null> }) {
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); onOpen(true); onDown(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (finePointer()) onEnter(); else e.currentTarget.blur(); }
    else if (e.key === 'Escape' && query !== '') { e.preventDefault(); e.stopPropagation(); onQuery(''); }
  };
  const fold = open ? t('Hide the list of filters') : t('Show the list of filters');
  return (
    <div className="flex h-9 w-full min-w-0 items-center gap-2 rounded-lg bg-slate-100/80 px-3 text-slate-500 ring-1 ring-inset ring-slate-200 transition-shadow has-[input:focus]:ring-2 has-[input:focus]:ring-[var(--brand)] hover:ring-slate-300 has-[input:focus]:hover:ring-[var(--brand)] sm:max-w-xl dark:bg-slate-800/60 dark:text-slate-400 dark:ring-slate-700 dark:hover:ring-slate-600 dark:has-[input:focus]:hover:ring-[var(--brand)]">
      <SearchIcon />
      <input ref={field} type="text" inputMode="search" enterKeyHint="done" autoComplete="off" spellCheck={false} value={query} placeholder={t('Find a filter…')} aria-label={t('Find filters by name, group or keyword')} aria-controls={listId} data-filter-field
        className="tap-text h-full min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-500 dark:text-slate-100 dark:placeholder:text-slate-400"
        onClick={() => onOpen(true)} onChange={(e) => { onQuery(e.target.value); onOpen(true); }} onKeyDown={onKey} />
      {query !== '' && <button type="button" className={ICON_BUTTON} title={t('Clear the text')} aria-label={t('Clear the text')} data-filter-clear onClick={() => { onQuery(''); field.current?.focus(); }}><CloseIcon /></button>}
      <button type="button" className={ICON_BUTTON} title={fold} aria-label={fold} aria-expanded={open} aria-controls={listId} data-filter-toggle onClick={() => onOpen(!open)}><span className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden><ChevronDownIcon /></span></button>
    </div>
  );
}
