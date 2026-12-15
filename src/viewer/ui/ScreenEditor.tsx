/// <reference lib="esnext" />
import { useState } from 'react';
import { t } from '../app/i18n';
import { addShown, dropFilter, dropShown, setFilter, type ScreenDef } from '../app/screens';
import { ColumnSelect, FIELD_CLASS } from './ColumnSelect';
import { columnLabel, COLUMNS } from './position-cols';
import { pillClass, pillStyle } from './Pills';
import { ArrowDownIcon, ArrowUpIcon } from './icons';

const BTN = 'hit rounded-md px-2 py-0.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800';
const KEYS = (): string[] => COLUMNS().map((c) => c.key);
const FILTER_KEYS = (): string[] => COLUMNS().filter((c) => !c.noFilter).map((c) => c.key);

// The details of a screen, editable (owner 2026-12-14: "expand it to see details/configs, then change it, then save or
// reset or do nothing and it will be kept by our browser"): filters by column, the sort, the columns turned on. Every
// change goes to `onChange` (kept as a draft); once the values differ from the saved ones `changed` shows Save as and
// Reset, and for an own screen also Save and Delete. The rules are pure functions of app/screens.ts, this only draws
export function ScreenEditor({ id, def, changed, own, onChange, onReset, onSave, onSaveAs, onDelete }: {
  id: string; def: ScreenDef; changed: boolean; own: boolean; onChange: (d: ScreenDef) => void; onReset: () => void; onSave: () => void; onSaveAs: (name: string) => void; onDelete: () => void;
}) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const row = 'grid grid-cols-[max-content_1fr] items-center gap-x-4 gap-y-1';
  const filters = Object.keys(def.filters);
  const free = FILTER_KEYS().filter((k) => filters.indexOf(k) < 0);
  const left = KEYS().filter((k) => def.show.indexOf(k) < 0);
  return (
    <div id={`screen-${id}-details`} className="flex flex-col gap-2 px-[var(--panel-pad-x)] pb-3 pl-[calc(var(--panel-pad-x)+2.25rem)] text-xs">
      <div className={row}>
        <span className="self-start pt-1 text-muted">{t('Filters')}</span>
        <div className="flex flex-col gap-1">
          {filters.map((k) => (
            <div key={k} className="flex items-center gap-2" data-filter={k}>
              <span className="w-28 flex-none truncate">{columnLabel(k)}</span>
              <input className={`${FIELD_CLASS} min-w-0 flex-1`} aria-label={`${t('Filter of')} ${columnLabel(k)}`} value={def.filters[k]} onChange={(e) => onChange(setFilter(def, k, e.target.value))} />
              <button type="button" className={BTN} aria-label={`${t('Remove')} ${columnLabel(k)}`} title={t('Remove')} onClick={() => onChange(dropFilter(def, k))}>✕</button>
            </div>
          ))}
          <div><ColumnSelect plus label={t('Add filter')} keys={free} onPick={(k) => onChange(setFilter(def, k, ''))} /></div>
        </div>
      </div>
      <div className={row}>
        <span className="text-muted">{t('Sort')}</span>
        <div className="flex items-center gap-2">
          <ColumnSelect label={t('Sort column')} keys={KEYS()} value={def.sort.key} onPick={(k) => onChange({ ...def, sort: { key: k, dir: def.sort.dir } })} />
{/* both directions are drawn, the chosen one filled (owner 2026-12-15: "for sort we must see icon arrow up and then arrow down") */}
          {([1, -1] as const).map((d) => (
            <button key={d} type="button" data-sort-dir={d} aria-pressed={def.sort.dir === d} className={`${pillClass(def.sort.dir === d)} !px-2`} style={pillStyle(def.sort.dir === d)}
              aria-label={d === 1 ? t('Ascending') : t('Descending')} title={d === 1 ? t('Ascending') : t('Descending')}
              onClick={() => onChange({ ...def, sort: { key: def.sort.key, dir: d } })}>{d === 1 ? <ArrowUpIcon /> : <ArrowDownIcon />}</button>
          ))}
        </div>
      </div>
      <div className={row}>
        <span className="self-start pt-1 text-muted">{t('Columns shown')}</span>
        <div className="flex flex-wrap items-center gap-1" data-shown>
          {def.show.map((k) => (
            <span key={k} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">{columnLabel(k)}
              <button type="button" className="hit text-muted" aria-label={`${t('Remove')} ${columnLabel(k)}`} title={t('Remove')} onClick={() => onChange(dropShown(def, k))}>✕</button>
            </span>
          ))}
          <ColumnSelect plus label={t('Add column')} keys={left} onPick={(k) => onChange(addShown(def, k))} />
        </div>
      </div>
      {(changed || own) && (
        <div className="flex flex-wrap items-center gap-1" data-screen-actions>
          {naming ? (
            <>
              <input className={`${FIELD_CLASS} min-w-0 flex-1`} aria-label={t('Screen name')} placeholder={t('Screen name')} value={name} maxLength={40} autoFocus onChange={(e) => setName(e.target.value)} />
              <button type="button" className={BTN} disabled={name.trim() === ''} onClick={() => { onSaveAs(name); setNaming(false); setName(''); }}>{t('Save')}</button>
              <button type="button" className={BTN} onClick={() => setNaming(false)}>{t('Cancel')}</button>
            </>
          ) : (
            <>
              {changed && <button type="button" className={BTN} data-save-as onClick={() => setNaming(true)}>{t('Save as')}</button>}
              {changed && own && <button type="button" className={BTN} data-save onClick={onSave}>{t('Save')}</button>}
              {changed && <button type="button" className={BTN} data-reset onClick={onReset}>{t('Reset')}</button>}
              {own && <button type="button" className={BTN} data-delete onClick={onDelete}>{t('Delete')}</button>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
