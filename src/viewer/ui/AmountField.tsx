/// <reference lib="esnext" />
import { useEffect, useRef, useState } from 'react';
import { parseAmount } from '../app/tax-household';

// One number typed in ⚙️ Settings (rules/reusable-components.md: the wages, the pre-tax money, the dependents and the
// itemized deduction of Settings -> Taxes): its name and a box. Commas and a $ may be typed; each usable number is kept
// at once, a box that reads as no number is framed red and keeps the last good one; leaving the box shows the kept value
// again with its thousands. `integer` and `max` narrow what is usable (the count of dependents)
const shown = (n: number): string => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

export function AmountField({ label, value, onSave, integer = false, max, name }: { label: string; value: number; onSave: (n: number) => void; integer?: boolean; max?: number; name: string }) {
  const [text, setText] = useState(() => shown(value));
  const editing = useRef(false);
  // a value changed elsewhere (an import, a reset) shows unless the owner is typing in the box
  useEffect(() => { if (!editing.current) setText(shown(value)); }, [value]);
  const read = (s: string): number | null => {
    const n = parseAmount(s);
    return n === null || (integer && !Number.isInteger(n)) || (max !== undefined && n > max) ? null : n;
  };
  const bad = read(text) === null;
  return (
    <label className="flex items-center gap-2" data-amount-field={name}>
      <span className="w-32 flex-none text-xs font-medium text-slate-700 dark:text-slate-200">{label}</span>
      <input type="text" inputMode={integer ? 'numeric' : 'decimal'} autoComplete="off" spellCheck={false} value={text} aria-invalid={bad || undefined}
        className={`tap-text num h-8 w-28 min-w-0 rounded-md border bg-white px-2 text-right dark:bg-slate-900 ${bad ? 'border-rose-500 dark:border-rose-400' : 'border-slate-300 dark:border-slate-600'}`}
        onFocus={() => { editing.current = true; }}
        onBlur={() => { editing.current = false; setText(shown(value)); }}
        onChange={(e) => {
          setText(e.target.value);
          const n = read(e.target.value);
          if (n !== null && n !== value) onSave(n);
        }} />
    </label>
  );
}
