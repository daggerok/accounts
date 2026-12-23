/// <reference lib="esnext" />

// A labelled day of the browser's own calendar (rules/reusable-components.md): From and To of ui/DateRangeForm.tsx, a
// box as high as the search box and the pills around it. `mark` names the field for the tests
export function DateField({ id, label, value, min, max, onChange, mark }: { id: string; label: string; value: string; min?: string; max?: string; onChange: (v: string) => void; mark: string }) {
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <input id={id} type="date" value={value} min={min} max={max} onChange={(e) => onChange(e.target.value)}
        className="tap-text h-7 w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 outline-none focus:border-brand dark:border-slate-600 dark:bg-slate-900" {...{ [`data-${mark}`]: true }} />
    </>
  );
}
