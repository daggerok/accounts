import { useEffect, useRef, useState } from 'react';
import { t } from '../app/i18n';
import { FIELD_CLASS } from './ColumnSelect';
import { Z } from './layers';
import { roundClass } from './Pills';

export type MenuItem = { value: string; label: string; title?: string; disabled?: boolean };
export type MenuGroup = { label: string; items: MenuItem[] };

/** the typed text keeps the items whose label or group label contains it (case-insensitive); groups left empty are dropped, the order stays */
export function filterMenu(groups: readonly MenuGroup[], query: string): MenuGroup[] {
  const q = query.trim().toLowerCase();
  if (!q) return groups.map((g) => ({ ...g, items: [...g.items] })).filter((g) => g.items.length > 0);
  return groups
    .map((g) => ({ ...g, items: g.label.toLowerCase().includes(q) ? [...g.items] : g.items.filter((i) => i.label.toLowerCase().includes(q)) }))
    .filter((g) => g.items.length > 0);
}

/** the values that can be picked, in the order shown */
export const enabledValues = (groups: readonly MenuGroup[]): string[] => groups.flatMap((g) => g.items.filter((i) => !i.disabled).map((i) => i.value));

/** the highlight moves by `step` over the enabled values and wraps; no current value starts at the first (step 1) or the last (step -1) */
export function moveHighlight(values: readonly string[], current: string | undefined, step: 1 | -1): string | undefined {
  if (values.length === 0) return undefined;
  const at = current === undefined ? -1 : values.indexOf(current);
  if (at < 0) return step === 1 ? values[0] : values[values.length - 1];
  return values[(at + step + values.length) % values.length];
}

// The round + button that opens a search box with the grouped list under it (owner 2026-12-20: "when i click on + i should have input where i
// can type for search and not to scroll such a big amount of fields"). Typing narrows by item or group name; arrows and Enter pick, Esc closes
export function SearchMenu({ label, hint, groups, onPick }: { label: string; hint?: string; groups: MenuGroup[]; onPick: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<string | undefined>(undefined);
  const wrap = useRef<HTMLSpanElement>(null);
  const shown = filterMenu(groups, query);
  const values = enabledValues(shown);
  const current = active !== undefined && values.includes(active) ? active : values[0];
  const close = (): void => { setOpen(false); setQuery(''); setActive(undefined); };
  const pick = (v: string): void => { close(); onPick(v); };

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent): void => { if (wrap.current && !wrap.current.contains(e.target as Node)) close(); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);
  useEffect(() => { wrap.current?.querySelector('[data-active="true"]')?.scrollIntoView?.({ block: 'nearest' }); }, [current, open]);

  const onKey = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActive(moveHighlight(values, current, e.key === 'ArrowDown' ? 1 : -1)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (current !== undefined) pick(current); }
  };

  return (
    <span ref={wrap} className="relative inline-flex" onKeyDown={open ? onKey : undefined}>
      <button type="button" aria-label={label} aria-haspopup="listbox" aria-expanded={open} title={hint ?? label} className={`${roundClass(false)} outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]`} onClick={() => (open ? close() : setOpen(true))}>
        <svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true"><path d="M6 2v8M2 6h8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
      </button>
      {open && (
        <div data-search-menu className={`absolute left-0 top-full ${Z.tip} mt-1 flex max-h-80 w-64 max-w-[80vw] flex-col gap-1 glass rounded-xl border border-slate-200 p-2 text-xs shadow-lg dark:border-slate-700`}>
          <input autoFocus type="text" role="combobox" aria-expanded aria-label={t('Search')} placeholder={t('Search')} value={query} className={`${FIELD_CLASS} w-full`} onChange={(e) => { setQuery(e.target.value); setActive(undefined); }} />
          <div role="listbox" className="min-h-0 flex-1 overflow-auto">
            {shown.length === 0 && <div className="px-2 py-1.5 text-slate-500 dark:text-slate-400">{t('No match')}</div>}
            {shown.map((g) => (
              <div key={g.label} role="group" aria-label={g.label}>
                <div className="px-2 pb-0.5 pt-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{g.label}</div>
                {g.items.map((i) => (
                  <div key={i.value} role="option" aria-selected={i.value === current} aria-disabled={i.disabled || undefined} data-value={i.value} data-active={i.value === current} title={i.title} tabIndex={-1}
                    className={`rounded-md px-2 py-1 ${i.disabled ? 'cursor-not-allowed text-slate-400 opacity-60' : `cursor-pointer text-slate-800 dark:text-slate-100 ${i.value === current ? 'bg-slate-200/80 dark:bg-slate-700/70' : 'hover:bg-slate-200/60 dark:hover:bg-slate-700/50'}`}`}
                    onMouseDown={(e) => e.preventDefault()} onClick={() => { if (!i.disabled) pick(i.value); }}>
                    {i.label}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </span>
  );
}
