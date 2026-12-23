/// <reference lib="esnext" />

// A labelled day of the browser's own calendar (rules/reusable-components.md): From and To of the Timeframe menu (Closed)
// and of the typed dates of the Growth analytics lines. `mark` names the field for the tests
export function DateField({ id, label, value, min, max, onChange, onBlur, mark }: { id: string; label: string; value: string; min?: string; max?: string; onChange: (v: string) => void; onBlur?: () => void; mark: string }) {
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <input id={id} type="date" value={value} min={min} max={max} onChange={(e) => onChange(e.target.value)} onBlur={onBlur}
        className="tap-text rounded border border-slate-300 bg-white px-1 py-0.5 dark:border-slate-600 dark:bg-slate-900" {...{ [`data-${mark}`]: true }} />
    </>
  );
}
