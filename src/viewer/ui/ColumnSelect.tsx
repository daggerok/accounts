/// <reference lib="esnext" />
import { columnLabel } from './position-cols';

export const FIELD_CLASS = 'rounded-md border border-slate-200 bg-transparent px-2 py-1 text-xs dark:border-slate-700';

// A pick of a column by its name (the Screens editor, three times: add a filter, the sort column, add a shown column): a
// native select that shows `placeholder` and calls onPick with the key; with `value` it shows that column instead
// `plus` draws a round + button instead of the box (owner 2026-12-15: "we should see circled button +"): the select is laid
// over it with no color, so a click still opens the native list of columns and the label is its tooltip and name
export function ColumnSelect({ label, keys, value, placeholder, plus, onPick }: { label: string; keys: readonly string[]; value?: string; placeholder?: string; plus?: boolean; onPick: (key: string) => void }) {
  if (plus) {
    return (
      <span className="relative inline-flex h-7 w-7 flex-none items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700" title={label}>
        <svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true"><path d="M6 2v8M2 6h8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        <select aria-label={label} title={label} className="absolute inset-0 h-full w-full cursor-pointer rounded-full opacity-0" value="" onChange={(e) => { if (e.target.value) onPick(e.target.value); }}>
          <option value="" disabled hidden>{label}</option>
          {keys.map((k) => <option key={k} value={k}>{columnLabel(k)}</option>)}
        </select>
      </span>
    );
  }
  return (
    <select aria-label={label} className={FIELD_CLASS} value={value ?? ''} onChange={(e) => { if (e.target.value) onPick(e.target.value); }}>
      {value === undefined && <option value="">{placeholder ?? label}</option>}
      {keys.map((k) => <option key={k} value={k}>{columnLabel(k)}</option>)}
    </select>
  );
}
