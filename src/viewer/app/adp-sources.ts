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


export const asAdpHidden = (x: unknown): AdpSourceChip[] =>
  Array.isArray(x) ? ADP_SOURCES.filter((s) => x.indexOf(s) >= 0) : [];

/** the checkbox of a chip: on -> off, off -> on */
export const toggleSource = (hidden: readonly AdpSourceChip[], s: AdpSourceChip): AdpSourceChip[] =>
  hidden.indexOf(s) >= 0 ? hidden.filter((x) => x !== s) : ADP_SOURCES.filter((x) => x === s || hidden.indexOf(x) >= 0);

/** a click on a chip: only it is shown (as an account chip of Fidelity) */
export const onlySource = (s: AdpSourceChip): AdpSourceChip[] => ADP_SOURCES.filter((x) => x !== s);

/** the All sources checkbox: every chip shown, or (when all are shown) none. The strip always has every chip, rows or
 * not (owner 2026-11-30: "we should see all the controls no matter if there are some elements or not") */
export const allSources = (hidden: readonly AdpSourceChip[]): AdpSourceChip[] => (hidden.length ? [] : ADP_SOURCES.slice());

/** the rows of the shown chips */
export const adpShown = <T extends Pick<AdpTxn, 'kind' | 'source'>>(rows: readonly T[], hidden: readonly AdpSourceChip[]): T[] =>
  hidden.length ? rows.filter((r) => hidden.indexOf(sourceChip(r)) < 0) : rows.slice();

/**
 * The contributions by how they are taxed as allocation slices (owner 2026-12-01: "my contributions allocation ...
 * Allocation by fund and Allocation by Tax"): my Roth money (taxed now, free later), my pre-tax money and the employer's
 * (taxed when taken out), each with its share of all three; `names`: the words of the three, the largest first
 */
/**
 * The tax colour of a 401k money source (owner 2026-12-04: "these are should be according to our style ... Roth is tax
 * free and pre-tax is Ordinary? and there are no qualified"): the Roth money comes out with no tax (tax-free, green);
 * the pre-tax and the employer's money are tax-deferred and taxed as ordinary income when taken out (ordinary, amber);
 * nothing in a 401k is qualified
 */
export type SourceKey = 'roth' | 'pretax' | 'employer';
export const sourceTone = (k: SourceKey): 'free' | 'ordinary' => (k === 'roth' ? 'free' : 'ordinary');

export function taxSlices(v: { roth: number; pretax: number; employer: number }, names: { roth: string; pretax: string; employer: string }, notes: { free: string; deferred: string }): Array<{ name: string; value: number; pct: number; note: string; noteTone: 'free' | 'ordinary' }> {
  const total = v.roth + v.pretax + v.employer;
  // the advantage in a column of its own (owner 2026-12-01: "Roth column then tax-free column then percentage")
  return (['roth', 'pretax', 'employer'] as const)
    // the note in the tax colours of the whole app (ui/taxTone.ts): tax-free green, tax-deferred amber (ordinary income later)
    .map((k) => ({ name: names[k], note: k === 'roth' ? notes.free : notes.deferred, noteTone: sourceTone(k), value: v[k], pct: total > 0 ? (v[k] / total) * 100 : 0 }))
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value);
}

/** a row of the 401k history with an id for the tables (ui/AdpHistoryTable.tsx) */
export type AdpRow = AdpTxn & { id: string };
/** the stored rows with their ids, the newest day first (rows of one day: the later read first), whatever order they are stored in */
export const adpRows = (rows: readonly AdpTxn[]): AdpRow[] =>
  rows.map((r, i) => ({ r: { ...r, id: `${r.date}|${i}` } as AdpRow, i })).sort((a, b) => (a.r.date < b.r.date ? 1 : a.r.date > b.r.date ? -1 : b.i - a.i)).map((x) => x.r);
