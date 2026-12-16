/// <reference lib="esnext" />
import { useState } from 'react';
import { t } from '../app/i18n';
import { addShown, dropFilter, dropShown, flatFilters, setFilter, type ScreenDef } from '../app/screens';
import type { Kind } from '../app/derive';
import { FormulaLine } from './FormulaLine';
import { MatchCounter } from './MatchCounter';
import { ColumnSelect, FIELD_CLASS } from './ColumnSelect';
import { columnLabel, COLUMNS } from './position-cols';
import { pillStyle, roundClass } from './Pills';
import { RemoveButton } from './RemoveButton';
import { ArrowDownIcon, ArrowUpIcon } from './icons';

const BTN = 'hit rounded-full bg-slate-100 px-3.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200 disabled:opacity-40 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700';
const PRIMARY = 'hit rounded-full px-3.5 py-1 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40 dark:text-slate-900';
const LABEL = 'text-[11px] font-semibold uppercase tracking-wider text-slate-400';
const KEYS = (): string[] => COLUMNS().map((c) => c.key);
const FILTER_KEYS = (): string[] => COLUMNS().filter((c) => !c.noFilter).map((c) => c.key);

// The details of a screen, editable (owner 2026-12-14: "expand it to see details/configs, then change it, then save or
// reset or do nothing and it will be kept by our browser"): filters by column, the sort, the columns turned on. Every
// change goes to `onChange` (kept as a draft); once the values differ from the saved ones `changed` shows Save as and
// Reset, and for an own screen also Save and Delete. The rules are pure functions of app/screens.ts, this only draws. On top the
// formula of the screen and how many securities it lists (`kind`: the Funds and Stocks of the Positions head card); the rows of
// filters only for a screen of plain column filters (a tree with groups, OR or ! is edited by the builder, which comes later)
export function ScreenEditor({ id, def, kind, changed, own, onChange, onReset, onSave, onSaveAs, onDelete }: {
  id: string; def: ScreenDef; kind: Kind; changed: boolean; own: boolean; onChange: (d: ScreenDef) => void; onReset: () => void; onSave: () => void; onSaveAs: (name: string) => void; onDelete: () => void;
}) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const row = 'grid grid-cols-[5.5rem_1fr] items-center gap-x-4 gap-y-1';
  const flat = flatFilters(def.tree);
  const filters = flat ? Object.keys(flat) : [];
  const free = FILTER_KEYS().filter((k) => filters.indexOf(k) < 0);
  const left = KEYS().filter((k) => def.show.indexOf(k) < 0);
  return (
    <div id={`screen-${id}-details`} className="px-[var(--panel-pad-x)] pb-3 pl-[calc(var(--panel-pad-x)+2.25rem)] text-xs">
    <div className="flex flex-col gap-4 rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-200/80 dark:bg-slate-800/30 dark:ring-slate-700/60">
      <div className="flex flex-col gap-1">
        <FormulaLine tree={def.tree} />
        <MatchCounter tree={def.tree} kind={kind} />
      </div>
      {flat && <div className={row}>
        <span className={`${LABEL} self-start pt-2`}>{t('Filters')}</span>
        <div className="flex flex-col gap-2">
          {filters.map((k) => (
            <div key={k} className="flex items-center gap-2" data-filter={k}>
              <RemoveButton label={`${t('Remove')} ${columnLabel(k)}`} onClick={() => onChange(dropFilter(def, k))} />
              <span className="w-28 flex-none truncate font-medium text-slate-700 dark:text-slate-200">{columnLabel(k)}</span>
              <input className={`${FIELD_CLASS} min-w-0 flex-1`} aria-label={`${t('Filter of')} ${columnLabel(k)}`} value={flat[k]} onChange={(e) => onChange(setFilter(def, k, e.target.value))} />
            </div>
          ))}
          <div><ColumnSelect plus label={t('Add filter')} keys={free} onPick={(k) => onChange(setFilter(def, k, ''))} /></div>
        </div>
      </div>}
      <div className={row}>
        <span className={LABEL}>{t('Sort')}</span>
        <div className="flex items-center gap-2">
          {def.sort === null ? (
            <ColumnSelect plus label={t('Add sort')} keys={KEYS()} onPick={(k) => onChange({ ...def, sort: { key: k, dir: 1 } })} />
          ) : (() => {
            const sort = def.sort;
            return (
              <>
                {/* every click target sits on the left (owner 2026-12-15: "all click we must do primarily on left") */}
                <RemoveButton label={t('Remove sort')} onClick={() => onChange({ ...def, sort: null })} />
                <ColumnSelect label={t('Sort column')} keys={KEYS()} value={sort.key} onPick={(k) => onChange({ ...def, sort: { key: k, dir: sort.dir } })} />
                {/* both directions are drawn, the chosen one filled (owner 2026-12-15: "for sort we must see icon arrow up and then arrow down") */}
                {([1, -1] as const).map((d) => (
                  <button key={d} type="button" data-sort-dir={d} aria-pressed={sort.dir === d} className={roundClass(sort.dir === d)} style={pillStyle(sort.dir === d)}
                    aria-label={d === 1 ? t('Ascending') : t('Descending')} title={d === 1 ? t('Ascending') : t('Descending')}
                    onClick={() => onChange({ ...def, sort: { key: sort.key, dir: d } })}>{d === 1 ? <ArrowUpIcon /> : <ArrowDownIcon />}</button>
                ))}
              </>
            );
          })()}
        </div>
      </div>
      <div className={row}>
        <span className={`${LABEL} self-start pt-1.5`}>{t('Columns shown')}</span>
        <div className="flex flex-wrap items-center gap-2" data-shown>
          <ColumnSelect plus label={t('Add column')} keys={left} onPick={(k) => onChange(addShown(def, k))} />
          {def.show.map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5 rounded-full bg-white py-1 pl-1.5 pr-3 font-medium text-slate-700 shadow-sm ring-1 ring-inset ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700">
              <RemoveButton small label={`${t('Remove')} ${columnLabel(k)}`} onClick={() => onChange(dropShown(def, k))} />
              {columnLabel(k)}
            </span>
          ))}
        </div>
      </div>
      {(changed || own) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-3 dark:border-slate-700/60" data-screen-actions>
          {naming ? (
            <>
              <input className={`${FIELD_CLASS} min-w-0 flex-1`} aria-label={t('Screen name')} placeholder={t('Screen name')} value={name} maxLength={40} autoFocus onChange={(e) => setName(e.target.value)} />
              <button type="button" className={PRIMARY} style={pillStyle(true)} disabled={name.trim() === ''} onClick={() => { onSaveAs(name); setNaming(false); setName(''); }}>{t('Save')}</button>
              <button type="button" className={BTN} onClick={() => setNaming(false)}>{t('Cancel')}</button>
            </>
          ) : (
            <>
              {changed && <button type="button" className={PRIMARY} style={pillStyle(true)} data-save-as onClick={() => setNaming(true)}>{t('Save as')}</button>}
              {changed && own && <button type="button" className={PRIMARY} style={pillStyle(true)} data-save onClick={onSave}>{t('Save')}</button>}
              {changed && <button type="button" className={BTN} data-reset onClick={onReset}>{t('Reset')}</button>}
              {own && <button type="button" className={BTN} data-delete onClick={onDelete}>{t('Delete')}</button>}
            </>
          )}
        </div>
      )}
    </div>
    </div>
  );
}
