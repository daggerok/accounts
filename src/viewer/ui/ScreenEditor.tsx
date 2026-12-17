/// <reference lib="esnext" />
import { useEffect, useState } from 'react';
import { t } from '../app/i18n';
import { addShown, dropShown, type ScreenDef } from '../app/screens';
import { treeNeeds } from '../app/screen-predicates';
import { editedNeeds } from '../app/screen-universe';
import type { Kind } from '../app/derive';
import { TreeBuilder } from './TreeBuilder';
import { FormulaLine } from './FormulaLine';
import { MatchCounter } from './MatchCounter';
import { ColumnSelect, FIELD_CLASS } from './ColumnSelect';
import { columnLabel, COLUMNS } from './position-cols';
import { pillStyle, roundClass } from './Pills';
import { ScreenShareRow } from './ScreenShareRow';
import { RemoveButton } from './RemoveButton';
import { ArrowDownIcon, ArrowUpIcon, ColumnsIcon, FilterIcon, SortIcon } from './icons';

const BTN = 'hit rounded-full bg-slate-100 px-3.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200 disabled:opacity-40 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700';
const PRIMARY = 'hit rounded-full px-3.5 py-1 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40 dark:text-slate-900';
const ROW = 'grid grid-cols-[1.5rem_1fr] items-center gap-x-2 gap-y-1';
// The label of an editor row: a small icon, the word only as tooltip and aria-label (owner 2026-12-16)
function RowLabel({ label, top, children }: { label: string; top?: boolean; children: React.ReactNode }) {
  return <span role="img" aria-label={label} title={label} className={`grid size-6 place-items-center text-slate-400 ${top ? 'self-start mt-1' : ''}`}>{children}</span>;
}
const KEYS = (): string[] => COLUMNS().map((c) => c.key);

// The details of a screen, editable (owner 2026-12-14: "expand it to see details/configs, then change it, then save or
// reset or do nothing and it will be kept by our browser"): the rules as a tree (the builder), the sort, the columns turned on. Every
// change goes to `onChange` (kept as a draft); once the values differ from the saved ones `changed` shows Save as and
// Reset, and for an own screen also Save and Delete. The rules are pure functions of app/screens.ts, this only draws. On top the
// formula of the screen and how many securities it lists (`kind`: the Funds and Stocks of the Positions head card); the rules are edited in the builder
export function ScreenEditor({ id, name: shareName, def, kind, changed, own, shared, onChange, onReset, onSave, onSaveAs, onDelete, onDismiss }: {
  id: string; name: string; def: ScreenDef; kind: Kind; changed: boolean; own: boolean; shared: boolean; onChange: (d: ScreenDef) => void; onReset: () => void; onSave: () => void; onSaveAs: (name: string) => void; onDelete: () => void; onDismiss: () => void;
}) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const row = ROW;
  // the feeds of the rules being edited are turned on while the row is open (Positions reads editedNeeds), off again on close
  const needs = treeNeeds(def.tree).join(',');
  useEffect(() => { editedNeeds.set(needs ? (needs.split(',') as ReturnType<typeof treeNeeds>) : []); return () => editedNeeds.set([]); }, [needs]);
  const left = KEYS().filter((k) => def.show.indexOf(k) < 0);
  return (
    <div id={`screen-${id}-details`} className="px-[var(--panel-pad-x)] pb-3 pl-[var(--screen-title-x)] text-xs">
    <div className="flex flex-col gap-4 rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-200/80 dark:bg-slate-800/30 dark:ring-slate-700/60">
      <div className="flex flex-col gap-1">
        <FormulaLine tree={def.tree} />
        <MatchCounter tree={def.tree} kind={kind} />
      </div>
      <div className={row}>
        <RowLabel top label={t('Filters')}><FilterIcon /></RowLabel>
        <TreeBuilder tree={def.tree} onChange={(tree) => onChange({ ...def, tree })} />
      </div>
      <div className={row}>
        <RowLabel label={t('Sort')}><SortIcon /></RowLabel>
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
        <RowLabel top label={t('Columns')}><ColumnsIcon /></RowLabel>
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
      <ScreenShareRow screen={{ name: shareName, def }} shared={shared} onDismiss={onDismiss}>
        {naming ? (
          <>
            <input className={`${FIELD_CLASS} min-w-0 flex-1`} aria-label={t('Screen name')} placeholder={t('Screen name')} value={name} maxLength={40} autoFocus onChange={(e) => setName(e.target.value)} />
            <button type="button" className={PRIMARY} style={pillStyle(true)} disabled={name.trim() === ''} onClick={() => { onSaveAs(name); setNaming(false); setName(''); }}>{t('Save')}</button>
            <button type="button" className={BTN} onClick={() => setNaming(false)}>{t('Cancel')}</button>
          </>
        ) : (
          <>
            {(changed || shared) && <button type="button" className={PRIMARY} style={pillStyle(true)} data-save-as onClick={() => setNaming(true)}>{t('Save as')}</button>}
            {changed && own && <button type="button" className={PRIMARY} style={pillStyle(true)} data-save onClick={onSave}>{t('Save')}</button>}
            {changed && <button type="button" className={BTN} data-reset onClick={onReset}>{t('Reset')}</button>}
            {own && <button type="button" className={BTN} data-delete onClick={onDelete}>{t('Delete')}</button>}
          </>
        )}
      </ScreenShareRow>
    </div>
    </div>
  );
}
