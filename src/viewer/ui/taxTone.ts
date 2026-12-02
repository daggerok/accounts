/// <reference lib="esnext" />
import type { TaxTone } from '../app/qualified';
import type { UpcomingPart } from '../app/upcoming-tax';

/**
 * The colour of a tax kind (app/qualified.ts taxTone), as the gains and losses of the Accounts card (owner 2026-12-02:
 * "green for tax-free, white for qualified and red for Ordinary like we have colors here"): tax-free --gain, qualified
 * the strong text colour --strong (white in the dark theme), ordinary --loss, the rest quiet
 */
export const TONE_COLOR: Record<TaxTone, string> = { free: 'var(--gain)', qualified: 'var(--strong)', ordinary: 'var(--loss)', plain: 'var(--s-other)' };
export const TONE_CLASS: Record<TaxTone, string> = {
  free: 'text-[var(--gain)]',
  qualified: 'text-[var(--strong)]',
  ordinary: 'text-[var(--loss)]',
  plain: 'text-slate-500 dark:text-slate-400',
};
/** the tone of a part of a Total's tax line */
export const partTone = (part: UpcomingPart): TaxTone => (part === 'free' || part === 'qualified' || part === 'ordinary' ? part : 'plain');
