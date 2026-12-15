/// <reference lib="esnext" />
import { columnLabel } from './position-cols';

export const FIELD_CLASS = 'rounded-md border border-slate-200 bg-transparent px-2 py-1 text-xs dark:border-slate-700';

// A pick of a column by its name (the Screens editor, three times: add a filter, the sort column, add a shown column): a
// native select that shows `placeholder` and calls onPick with the key; with `value` it shows that column instead
export function ColumnSelect({ label, keys, value, placeholder, onPick }: { label: string; keys: readonly string[]; value?: string; placeholder?: string; onPick: (key: string) => void }) {
  return (
    <select aria-label={label} className={FIELD_CLASS} value={value ?? ''} onChange={(e) => { if (e.target.value) onPick(e.target.value); }}>
      {value === undefined && <option value="">{placeholder ?? label}</option>}
      {keys.map((k) => <option key={k} value={k}>{columnLabel(k)}</option>)}
    </select>
  );
}
