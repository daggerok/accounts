/// <reference lib="esnext" />
import { useLayoutEffect } from 'react';
import { finePointer } from '../app/focus';
import { t } from '../app/i18n';
import { firstHit, matchesQuery, pickerStep, plainHint, type SearchItem } from '../app/screen-search';
import { screenLabel, type Screen } from '../app/screens';
import { ScreenRow } from './ScreenRow';

// The grouped list of filters under a FilterField: the 🔍 panel (ui/ScreensPanel.tsx) and the page /quality
// (ui/QualityScreener.tsx) draw the same one. A click on a row turns it on or off in place, the arrows walk the checkboxes,
// ↑ on the first goes back to the field. The owner of the list keeps the text, the selection and what a row opens (`details`)

/** a filter of the list; `off`: it cannot join the selected ones, `edited`: its numbers differ from the saved ones */
export interface ListedScreen { s: Screen; hint: string; on: boolean; off?: boolean; edited?: boolean; item: SearchItem }
export interface ListedGroup { key: string; label: string; screens: readonly Screen[] }

/** the row Enter in the field toggles; a phone has no such row, its Enter puts the keyboard away */
export const enterRow = (rows: readonly ListedScreen[], query: string): string | null => (finePointer() ? firstHit(rows.filter((r) => !r.off).map((r) => r.item), query) : null);

/** a step of the arrows from `row` (null is the field); false when the key is no step */
export function stepRows(list: HTMLElement | null, field: HTMLElement | null, row: Element | null, key: string): boolean {
  const boxes = Array.from(list?.querySelectorAll<HTMLInputElement>('[data-pick] input:not(:disabled)') ?? []);
  const to = pickerStep(boxes.length, boxes.findIndex((b) => b.closest('[data-pick]') === row), key);
  if (to === null) return false;
  (to === 'field' ? field : boxes[to])?.focus();
  return true;
}

export function ScreenList({ id, list, field, open, query, rows, groupsOf, enter, onToggle, details, detailsId, scroller, className = '' }: {
  id: string; list: React.RefObject<HTMLDivElement | null>; field: React.RefObject<HTMLInputElement | null>; open: boolean; query: string; rows: readonly ListedScreen[];
  groupsOf: (found: Screen[]) => ListedGroup[]; enter: string | null; onToggle: (s: Screen) => void; details: (s: Screen) => React.ReactNode; detailsId: (id: string) => string;
  /** the box that scrolls the list, a selector: it goes back to the top with a new text */ scroller: string; className?: string;
}) {
  useLayoutEffect(() => { const box = list.current?.closest(scroller); if (box) box.scrollTop = 0; }, [query, open]);
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const row = (e.target as HTMLElement).closest('[data-pick]');
    if (!row) return;
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement) { e.preventDefault(); e.target.click(); }
    else if (stepRows(list.current, field.current, row, e.key)) e.preventDefault();
  };
  const groups = groupsOf(rows.filter((r) => matchesQuery(r.item.text, query)).map((r) => r.s)).filter((g) => g.screens.length > 0);
  return (
    <div ref={list} id={id} role="group" aria-label={t('Screens')} className={className} onKeyDown={onKey}>
      {groups.length === 0 && <p className="px-[var(--panel-pad-x)] py-2 text-sm text-muted" data-no-match>{t('No match')}</p>}
      {groups.map((g) => (
        <section key={g.key} role="group" aria-label={g.label} data-screen-group={g.key}>
          <div className="px-[var(--panel-pad-x)] pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wide text-muted">{g.label}</div>
          <ul>
            {g.screens.map((s) => {
              const r = rows.find((x) => x.s.id === s.id)!;
              const name = screenLabel(s);
              return (
                <ScreenRow key={s.id} id={s.id} name={name} hint={r.off ? t('At most 3 levels of groups') : plainHint(name, r.hint)} picked={r.on} off={!!r.off} enter={enter === s.id} edited={!!r.edited} body={detailsId(s.id)} onToggle={() => onToggle(s)}>
                  {details(s)}
                </ScreenRow>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
