/// <reference lib="esnext" />
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from './Check';
import { EMPTY_CHOICE, choiceRules, listButtons, type ChoiceMatch, type ListRules } from '../../shared/choice-filter';
import { t } from '../app/i18n';
import { DASH } from '../app/format';
import { SlidersIcon } from './icons';
import { listSpot } from '../app/list-spot';
import { Z } from './layers';
import { useOutsidePress } from './useOutsidePress';

// The quick list before a column's name (owner 2026-11-28, like the Type and Media lists of the twitter app; the sliders
// icon before the name since 2026-12-06, it was a funnel after it): a list of the values the column holds, each with a
// box; ticking writes the pick into the column's filter text, so the filter input under it shows it and can still be
// edited by hand (shared/choice-filter.ts). Under the boxes All ticks every value and None unticks every one (owner
// 2026-12-06: one "All" that took the picks out read as "none"); each is off when it would change nothing. In the brand
// colour while something is picked

const LIST_BUTTON = 'block w-full rounded-md border border-slate-200 px-2 py-1 text-center text-slate-600 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700';

// `rules`: a list that writes its own text (the named ranges of Market cap); `name` and `hint` give an entry its shown word and tooltip
// `match`: a pick is the whole cell (exact, the default) or one of the words a cell holds (contains: the Sweep chips)
export function ChoiceFilter({ label, choices, value, onChange, match = 'exact', rules, name, hint }: { label: string; choices: readonly string[]; value: string; onChange: (value: string) => void; match?: ChoiceMatch; rules?: ListRules; name?: (choice: string) => string; hint?: (choice: string) => string | undefined }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<{ left: number; top: number; maxHeight: number } | null>(null);
  // a press outside the button and its list closes it
  useOutsidePress([box, list], () => setOpen(false), open, 'mouse');
  useEffect(() => {
    if (!open) return undefined;
    // drawn over the page, the list would stay behind when the table scrolls: a scroll anywhere but in the list closes it
    const scrolled = (e: Event) => { if (!list.current?.contains(e.target as Node)) setOpen(false); };
    const resized = () => setOpen(false);
    document.addEventListener('scroll', scrolled, true);
    window.addEventListener('resize', resized);
    return () => { document.removeEventListener('scroll', scrolled, true); window.removeEventListener('resize', resized); };
  }, [open]);
  // the list is drawn into the window it belongs to (a ⤢ window, else <body>), over the page at the button: a table's
  // head box cuts what leaves it (Positions' head showed one line of four), app/list-spot.ts places it
  useLayoutEffect(() => {
    if (!open) { setSpot(null); return; }
    const b = box.current?.getBoundingClientRect();
    if (!b) return;
    setSpot(listSpot({ anchor: { left: b.left, bottom: b.bottom }, width: list.current?.offsetWidth ?? 192, view: { width: window.innerWidth, height: window.innerHeight } }));
  }, [open, choices.length]);
  const host = open && typeof document !== 'undefined' ? box.current?.closest<HTMLElement>('[role="dialog"]') ?? document.body : null;
  const r = rules ?? choiceRules(choices, match);
  const picked = r.picked(value);
  const can = rules ? { all: picked.length < choices.length, none: picked.length > 0 } : listButtons(value, choices, match);
  const text = picked.length ? t('{name}: {n} chosen. Click to choose', { name: label, n: picked.length }) : t('{name}: choose from a list', { name: label });
  return (
    <span ref={box} className="relative flex-none" onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); } }} data-choice-filter>
      <button type="button" className={`hit grid h-[18px] w-[18px] place-items-center rounded transition-colors ${picked.length ? 'text-brand' : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200'}`}
        aria-haspopup="listbox" aria-expanded={open} title={text} aria-label={text} onClick={() => setOpen((v) => !v)} data-choice-button><SlidersIcon /></button>
      {open && host && createPortal((
        <div ref={list} role="listbox" aria-multiselectable="true" aria-label={label} style={spot ? { left: spot.left, top: spot.top, maxHeight: spot.maxHeight } : { visibility: 'hidden' }}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } }}
          className={`fixed ${Z.tip} min-w-48 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 text-left text-xs font-normal text-slate-800 shadow-lg dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100`} data-choice-list>
          {choices.map((c) => {
            const on = picked.indexOf(c) >= 0;
            const shown = c === EMPTY_CHOICE ? DASH : name ? name(c) : c; // the empty cells, as a cell shows one
            return (
              <label key={c} role="option" aria-selected={on} className="flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-md px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-700" title={hint?.(c)} data-choice={c}>
                <Check bare checked={on} label={shown} onChange={() => onChange(r.toggle(value, c))} />{shown}
              </label>
            );
          })}
          <div className="mt-1 grid grid-cols-2 gap-1">
            <button type="button" className={LIST_BUTTON} disabled={!can.all} onClick={() => onChange(r.all(value))} data-choice-all>{t('All')}</button>
            <button type="button" className={LIST_BUTTON} disabled={!can.none} onClick={() => onChange(r.none(value))} data-choice-none>{t('None')}</button>
          </div>
        </div>
      ), host)}
    </span>
  );
}
