/// <reference lib="esnext" />
import { watchScrollFade } from '../app/scroll-fade';

// A bordered list box of the columns window (both halves, ui/ColumnPicker.tsx): it takes the room its parent gives it,
// `head`, when given, is one fixed row on top (Symbol on the right; the lists of groups on the left have none) and only the rows under it scroll, so the
// filter stays in reach however far the list is scrolled (owner 2026-12-12: the filter scrolled away with the list)
export const LIST_BOX = 'flex min-h-0 flex-1 flex-col gap-1 rounded-xl border border-slate-200 p-2 text-sm dark:border-slate-700';
export const LIST_SCROLL = 'scroll-fade flex min-h-0 flex-1 flex-col gap-1 overflow-auto';

export function ListBox({ head, children }: { head?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={LIST_BOX} data-list-box>
      {head && <div className="shrink-0" data-list-head>{head}</div>}
      <div ref={watchScrollFade} className={LIST_SCROLL} data-list-scroll>{children}</div>
    </div>
  );
}
