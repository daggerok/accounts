/// <reference lib="esnext" />
// The money sources of the 401k as the navbar chips of the ADP pages (owner 2026-11-30: "I still see fidelity accs even if
// I on ADP tab"; decided before: Roth, Pre-tax, Employer match as the filter). A contribution belongs to its source; the
// rows with no source (dividends and earnings, transfers, fees) form one more chip, so any set can be shown. The choice
// is a list of the switched-off chips in the prefs (`adpHidden`), so a source seen for the first time shows
import type { AdpTxn } from '../../shared/adp/mykplan';

export const ADP_SOURCES = ['roth', 'pretax', 'employer', 'other'] as const;
export type AdpSourceChip = (typeof ADP_SOURCES)[number];

/** the chip of a row: the employee's Roth or pre-tax money, the employer's (match or non-elective), or the rest */
export function sourceChip(r: Pick<AdpTxn, 'kind' | 'source'>): AdpSourceChip {
  if (r.kind !== 'contribution') return 'other';
  if (r.source === 'roth' || r.source === 'pretax') return r.source;
  return r.source === '' ? 'other' : 'employer';
}

/** the chips the rows have, in the fixed order; all of them for no rows, so the strip never jumps */
export function sourcesIn(rows: readonly Pick<AdpTxn, 'kind' | 'source'>[]): AdpSourceChip[] {
  const seen = new Set(rows.map(sourceChip));
  return rows.length ? ADP_SOURCES.filter((s) => seen.has(s)) : ADP_SOURCES.slice();
}

export const asAdpHidden = (x: unknown): AdpSourceChip[] =>
  Array.isArray(x) ? ADP_SOURCES.filter((s) => x.indexOf(s) >= 0) : [];

/** the checkbox of a chip: on -> off, off -> on */
export const toggleSource = (hidden: readonly AdpSourceChip[], s: AdpSourceChip): AdpSourceChip[] =>
  hidden.indexOf(s) >= 0 ? hidden.filter((x) => x !== s) : ADP_SOURCES.filter((x) => x === s || hidden.indexOf(x) >= 0);

/** a click on a chip: only it is shown (as an account chip of Fidelity) */
export const onlySource = (s: AdpSourceChip): AdpSourceChip[] => ADP_SOURCES.filter((x) => x !== s);

/** the All sources checkbox: every chip shown, or (when all are shown) none */
export const allSources = (hidden: readonly AdpSourceChip[], present: readonly AdpSourceChip[]): AdpSourceChip[] =>
  present.every((s) => hidden.indexOf(s) < 0) ? ADP_SOURCES.slice() : [];

/** the rows of the shown chips */
export const adpShown = <T extends Pick<AdpTxn, 'kind' | 'source'>>(rows: readonly T[], hidden: readonly AdpSourceChip[]): T[] =>
  hidden.length ? rows.filter((r) => hidden.indexOf(sourceChip(r)) < 0) : rows.slice();
