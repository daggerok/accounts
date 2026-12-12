/// <reference lib="esnext" />
import { Fragment, useState, type CSSProperties } from 'react';
import { clickGroup, groupOpen, listsShown, splitAt, type SearchOverride } from '../app/column-groups';
import { filterColumns, orderAfterDrag, shownKeys, toggleKeys, turnOnFirst } from '../app/columns';
import { t } from '../app/i18n';
import { setPrefs } from '../app/prefs';
import { Check } from './Check';
import { ColumnGroupHead } from './ColumnGroupHead';
import { usePref } from './useStore';
import { LIST_ROW, SortableList } from './SortableList';
import { ColumnHelp } from './ColumnHelp';
import { ListBox } from './ListBox';
import { guideAsk } from '../app/guide';

// The positions columns, chosen in the ⤢ window (owner 2026-11-24, like Fidelity's "Create My View"): all columns by
// group on the left with a filter, the chosen ones on the right in the table's order, moved by their ≡ handle. Every
// change shows in the table at once, no Save; Default brings back the shipped view (`defaultHidden`: the columns that
// start hidden, prefs DEFAULT_PREFS), every column in its place.
// One grid for both halves (owner 2026-11-24: "geometrically in sync"): the same header row, boxes of the same height
// starting on the same line, every row LIST_ROW (SortableList, the list on the right uses it too) tall with the same
// padding, every checkbox on one vertical line; the filter and Symbol stay on top of their boxes while the rows under them
// scroll (ui/ListBox.tsx); the window takes the whole screen but the gutter and both boxes all of its height (owner
// 2026-12-12: about 14 rows shown and the rest of the window empty), on a phone one above the other, half each; the explanations of the columns are tooltips, so no row grows, and the ⓘ
// at the end of a row opens the Guide at the column (ui/ColumnHelp.tsx, owner 2026-12-09)
// `full`: the name in this list when the table's head shows a short one (F -> F (Fundamentals))
interface PickColumn { key: string; label: string; group: string; hint?: string; full?: string }

const HEAD = 'flex h-8 shrink-0 items-center justify-between gap-2';
const HALF = 'flex min-h-0 min-w-0 flex-col gap-2';

// `first`: the keys of the app's own columns; one of them switched on goes to the front of the table (app/columns.ts turnOnFirst)
export function ColumnPicker({ cols, order, hidden, defaultHidden, onChange, first = [] }: { cols: PickColumn[]; order: string[]; hidden: string[]; defaultHidden: readonly string[]; onChange: (p: { columns?: string[]; hidden?: string[] }) => void; first?: readonly string[] }) {
  const [q, setQ] = useState('');
  const closed = usePref('columnGroupsClosed');
  const [over, setOver] = useState<SearchOverride>({});
  const all = cols.map((c) => c.key);
  const byKey = new Map(cols.map((c) => [c.key, c]));
  const shown = shownKeys(all, order, hidden);
  const found = filterColumns(cols, q);
  const groups = Array.from(new Set(cols.map((c) => c.group))).map((g) => ({ name: g, cols: found.filter((c) => c.group === g) })).filter((g) => g.cols.length);
  // our groups in two lists of about the same height, the Fidelity groups in the third (app/column-groups.ts splitAt); the
  // split follows all the columns, not the found ones, so the lists do not jump while typing
  const names = Array.from(new Set(cols.map((c) => c.group)));
  const isOurs = (g: string) => cols.some((c) => c.group === g && first.indexOf(c.key) >= 0);
  const ours = names.filter(isOurs);
  const cut = splitAt(ours.map((g) => cols.filter((c) => c.group === g).length));
  const side = (gs: string[]) => ({ size: cols.filter((c) => gs.indexOf(c.group) >= 0).length, groups: groups.filter((g) => gs.indexOf(g.name) >= 0) });
  const sideA = side(ours.slice(0, cut));
  const sideB = side(ours.slice(cut));
  const fid = side(names.filter((g) => !isOurs(g)));
  // while the filter has text the lists with no match are left out and the others widen (app/column-groups.ts listsShown)
  const sides = [sideA, sideB, fid];
  const { show, none } = listsShown(q, sides.map((x) => x.groups.length));
  const nShown = Math.max(1, show.filter(Boolean).length);
  const setHidden = (h: string[]) => {
    // the own columns this change switches on, in their default order, each to the front
    const on = all.filter((k) => first.indexOf(k) >= 0 && hidden.indexOf(k) >= 0 && h.indexOf(k) < 0);
    if (!on.length) { onChange({ hidden: h }); return; }
    let next = order;
    let still = hidden;
    on.forEach((k) => { next = turnOnFirst(all, next, still, k, first); still = still.filter((x) => x !== k); });
    onChange({ hidden: h, columns: next });
  };

  const list = (title: string, count: number, gs: typeof groups, at: number) => (
    <section className={`${HALF} min-h-64 md:min-h-0 md:row-start-2 md:[grid-column:var(--at)]`} style={{ '--at': at } as CSSProperties} data-column-list>
      <ListBox head={<div className={HEAD}><h3 className="font-semibold">{title} <span className="text-sm font-normal text-muted">{count}</span></h3></div>}>
        {gs.map((g) => {
          const keys = g.cols.map((c) => c.key);
          const open = groupOpen(closed, g.name, q, over);
          return (
            <div key={g.name} className="flex flex-col gap-1" data-column-group>
              <ColumnGroupHead name={g.name} on={keys.filter((k) => hidden.indexOf(k) < 0).length} total={keys.length} open={open}
                onToggleAll={() => setHidden(toggleKeys(hidden, keys, keys.some((k) => hidden.indexOf(k) >= 0)))} onToggleOpen={() => { const r = clickGroup(closed, over, g.name, q); if (q.trim() === '') setPrefs({ columnGroupsClosed: r.closed }); else setOver(r.override); }} />
              {open && g.cols.map((c) => (
                <ColumnHelp key={c.key} hint={c.hint} ask={guideAsk('positions', c)} name={c.full ?? c.label} className={LIST_ROW}>
                  {(describedBy) => (
                    <label className="flex min-w-0 flex-1 items-center gap-2" aria-describedby={describedBy}>
                      <Check bare label={c.full ?? c.label} checked={hidden.indexOf(c.key) < 0} onChange={() => setHidden(toggleKeys(hidden, [c.key], hidden.indexOf(c.key) >= 0))} />
                      <span className="truncate">{c.full ?? c.label}</span>
                    </label>
                  )}
                </ColumnHelp>
              ))}
            </div>
          );
        })}
      </ListBox>
    </section>
  );

  return (
    <div className="grid min-h-0 flex-1 gap-x-4 gap-y-2 overflow-auto md:[grid-template-columns:repeat(var(--cols),minmax(0,1fr))] md:grid-rows-[2rem_minmax(0,1fr)] md:overflow-visible" style={{ '--cols': nShown + 1 } as CSSProperties} data-column-picker>
      {/* one filter above the three lists on the left (owner 2026-11-29: as wide as the rows under it) */}
      <div className="flex h-8 items-center md:row-start-1 md:[grid-column:1/var(--at)]" style={{ '--at': nShown + 1 } as CSSProperties}>
        <input className="tap-text h-7 w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 text-sm focus:border-brand-strong focus:outline-none dark:border-slate-600 dark:bg-slate-900"
          placeholder={t('Filter by column name')} aria-label={t('Filter by column name')} value={q} onChange={(e) => { setQ(e.target.value); setOver({}); }} data-column-filter />
      </div>
      {none && <p className={`${LIST_ROW} text-muted md:row-start-2 md:[grid-column:1]`} data-column-none>{t('Nothing found')}</p>}
      {[t('Our columns'), t('Our columns'), t('Fidelity columns')].map((title, i) => {
        if (!show[i]) return null;
        return <Fragment key={i}>{list(title, sides[i]!.size, sides[i]!.groups, show.slice(0, i).filter(Boolean).length + 1)}</Fragment>;
      })}
      <section className="flex min-h-64 min-w-0 flex-col gap-2 md:row-span-2 md:row-start-1 md:min-h-0 md:[grid-column:var(--at)]" style={{ '--at': nShown + 1 } as CSSProperties}>
        <div className={HEAD}>
          <h3 className="font-semibold">{t('Selected columns')} <span className="text-sm font-normal text-muted">{shown.length + 1}</span></h3>
          <button type="button" className="btn sm" title={t('The default columns back, each in its default place')} onClick={() => onChange({ columns: [], hidden: defaultHidden.slice() })}>{t('Default')}</button>
        </div>
        {/* Symbol always comes first, as on Fidelity */}
        <ListBox head={<div className={`${LIST_ROW} text-muted`}><Check bare checked disabled label={t('Symbol')} onChange={() => undefined} /><span className="flex-1">{t('Symbol')}</span></div>}>
          <SortableList keys={shown} label={(k) => byKey.get(k)?.full ?? byKey.get(k)?.label ?? k}
            onMove={(keys) => onChange({ columns: orderAfterDrag(all, order, hidden, keys) })}
            row={(k) => {
              const c = byKey.get(k);
              const name = c?.full ?? c?.label ?? k;
              return (
                <ColumnHelp hint={c?.hint} ask={c ? guideAsk('positions', c) : undefined} name={name} className="flex min-w-0 items-center gap-2">
                  {(describedBy) => (
                    <label className="flex min-w-0 flex-1 items-center gap-2" aria-describedby={describedBy}>
                      <Check bare checked label={name} onChange={() => setHidden(toggleKeys(hidden, [k], false))} />
                      <span className="truncate">{name}</span>
                    </label>
                  )}
                </ColumnHelp>
              );
            }} />
        </ListBox>
      </section>
    </div>
  );
}
