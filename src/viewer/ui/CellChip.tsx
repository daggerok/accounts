/// <reference lib="esnext" />
// The small chip of a table cell: the Sweep chips and the ETF strategy badges. `draft` (not checked yet) has a dashed
// border, `alert` is red, a warning; `brand` is the theme colour
export type CellTone = 'plain' | 'brand' | 'draft' | 'alert' | 'alertDraft';
const PLAIN = 'border-slate-300 bg-white text-slate-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300';
const ALERT = 'loss border-current bg-white dark:bg-slate-900';
const TONES: Record<CellTone, string> = {
  plain: PLAIN,
  brand: 'border-brand-ring bg-brand-soft text-brand-strong',
  draft: `border-dashed ${PLAIN}`,
  alert: ALERT,
  alertDraft: `border-dashed ${ALERT}`,
};

export function CellChip({ tone, children, ...rest }: React.HTMLAttributes<HTMLSpanElement> & { tone: CellTone }) {
  return <span className={`whitespace-nowrap rounded border px-1 text-2xs font-semibold leading-4 tracking-wide ${TONES[tone]}`} {...rest}>{children}</span>;
}
