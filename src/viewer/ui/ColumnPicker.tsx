/// <reference lib="esnext" />
import { useState } from 'react';
import { filterColumns, orderAfterDrag, shownKeys, toggleKeys, turnOnFirst } from '../app/columns';
import { t } from '../app/i18n';
import { Check } from './Check';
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

function GroupCheck({ keys, hidden, onHidden, label }: { keys: string[]; hidden: string[]; onHidden: (h: string[]) => void; label: string }) {
  const on = keys.filter((k) => hidden.indexOf(k) < 0).length;
  return (
    <Check bare label={label} checked={on === keys.length} mixed={on > 0 && on < keys.length} onChange={() => onHidden(toggleKeys(hidden, keys, on !== keys.length))} />
  );
}

// `first`: the keys of the app's own columns; one of them switched on goes to the front of the table (app/columns.ts turnOnFirst)
export function ColumnPicker({ cols, order, hidden, defaultHidden, onChange, first = [] }: { cols: PickColumn[]; order: string[]; hidden: string[]; defaultHidden: readonly string[]; onChange: (p: { columns?: string[]; hidden?: string[] }) => void; first?: readonly string[] }) {
  const [q, setQ] = useState('');
  const all = cols.map((c) => c.key);
  const byKey = new Map(cols.map((c) => [c.key, c]));
  const shown = shownKeys(all, order, hidden);
  const found = filterColumns(cols, q);
  const groups = Array.from(new Set(cols.map((c) => c.group))).map((g) => ({ name: g, cols: found.filter((c) => c.group === g) })).filter((g) => g.cols.length);
  const setHidden = (h: string[]) => {
    // the own columns this change switches on, in their default order, each to the front
    const on = all.filter((k) => first.indexOf(k) >= 0 && hidden.indexOf(k) >= 0 && h.indexOf(k) < 0);
    if (!on.length) { onChange({ hidden: h }); return; }
    let next = order;
    let still = hidden;
    on.forEach((k) => { next = turnOnFirst(all, next, still, k, first); still = still.filter((x) => x !== k); });
    onChange({ hidden: h, columns: next });
  };

  return (
    <div className="grid min-h-0 flex-1 grid-rows-2 gap-4 md:grid-cols-2 md:grid-rows-1" data-column-picker>
      <section className={HALF}>
        <div className={HEAD}>
          <h3 className="font-semibold">{t('All columns')} <span className="text-sm font-normal text-muted">{all.length + 1}</span></h3>
        </div>
        {/* the filter as wide as the rows and their highlights under it (owner 2026-11-29): a row's own side padding is
            for its text, the input has its border there */}
        <ListBox head={<div className="flex h-8 items-center">
          <input className="tap-text h-7 w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 text-sm focus:border-brand-strong focus:outline-none dark:border-slate-600 dark:bg-slate-900"
            placeholder={t('Filter by column name')} aria-label={t('Filter by column name')} value={q} onChange={(e) => setQ(e.target.value)} data-column-filter />
        </div>}>
          {groups.map((g) => {
            const keys = g.cols.map((c) => c.key);
            return (
              <div key={g.name} className="flex flex-col gap-1" data-column-group>
                <label className={`${LIST_ROW} rounded-md bg-slate-100 font-medium dark:bg-slate-800`}>
                  <GroupCheck keys={keys} hidden={hidden} onHidden={setHidden} label={t('Select all')} />
                  <span className="flex-1 truncate">{g.name}</span>
                  <span className="text-xs font-normal text-muted">{keys.filter((k) => hidden.indexOf(k) < 0).length}/{keys.length}</span>
                </label>
                {g.cols.map((c) => (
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
          {!groups.length && <p className={`${LIST_ROW} text-muted`}>{t('No column matches')}</p>}
        </ListBox>
      </section>
      <section className={HALF}>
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
