/// <reference lib="esnext" />
import type { TaxTone } from '../app/qualified';
import type { UpcomingPart } from '../app/upcoming-tax';

/** the text colour of a tax kind, the same as its slice in the allocation donuts (app/qualified.ts taxTone) */
export const TONE_CLASS: Record<TaxTone, string> = {
  free: 'text-[var(--gain)]',
  qualified: 'text-[var(--s4)]',
  ordinary: 'text-[var(--s2)]',
  plain: 'text-slate-500 dark:text-slate-400',
};
/** the tone of a part of a Total's tax line */
export const partTone = (part: UpcomingPart): TaxTone => (part === 'free' || part === 'qualified' || part === 'ordinary' ? part : 'plain');
