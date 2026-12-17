/// <reference lib="esnext" />
import { columnLabel } from './position-cols';
import { roundClass } from './Pills';

// The look of every field of the Screens editor (owner 2026-12-15: "very non modern styled", "very low quality"): a soft filled
// rounded box with a hairline inset ring and a brand ring on focus, no native border
export const FIELD_CLASS = 'rounded-lg bg-slate-100/80 px-3 py-1.5 text-xs text-slate-800 outline-none ring-1 ring-inset ring-slate-200 transition-shadow placeholder:text-slate-400 hover:ring-slate-300 focus:ring-2 focus:ring-[var(--brand)] dark:bg-slate-800/60 dark:text-slate-100 dark:ring-slate-700 dark:hover:ring-slate-600';

// Width of a rule's value input by its column type (owner 2026-12-16: not stretched to the end of the line): numbers narrow, text moderate; one place
export const valueWidth = (type: string): string => (type === 'string' ? 'w-56 max-w-full' : 'w-36 max-w-full');

// A pick of a column by its name (the Screens editor, three times: add a filter, the sort column, add a shown column): a
// native select that shows `placeholder` and calls onPick with the key; with `value` it shows that column instead
// `plus` draws a round + button instead of the box (owner 2026-12-15: "we should see circled button +"): the select is laid
// over it with no color, so a click still opens the native list of columns and the label is its tooltip and name
export function ColumnSelect({ label, hint, keys, value, placeholder, plus, onPick }: { label: string; hint?: string; keys: readonly string[]; value?: string; placeholder?: string; plus?: boolean; onPick: (key: string) => void }) {
  if (plus) {
    return (
      <span className={`relative ${roundClass(false)}`} title={hint ?? label}>
        <svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true"><path d="M6 2v8M2 6h8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        <select aria-label={label} title={hint ?? label} className="absolute inset-0 h-full w-full cursor-pointer rounded-full opacity-0" value="" onChange={(e) => { if (e.target.value) onPick(e.target.value); }}>
          <option value="" disabled hidden>{label}</option>
          {keys.map((k) => <option key={k} value={k}>{columnLabel(k)}</option>)}
        </select>
      </span>
    );
  }
  // the native arrow is dropped for one that matches the theme
  return (
    <span className="relative inline-flex items-center">
      <select aria-label={label} className={`${FIELD_CLASS} cursor-pointer appearance-none pr-8`} value={value ?? ''} onChange={(e) => { if (e.target.value) onPick(e.target.value); }}>
        {value === undefined && <option value="">{placeholder ?? label}</option>}
        {keys.map((k) => <option key={k} value={k}>{columnLabel(k)}</option>)}
      </select>
      <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" className="pointer-events-none absolute right-2.5 text-slate-400"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </span>
  );
}
