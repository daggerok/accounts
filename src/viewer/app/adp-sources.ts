/// <reference lib="esnext" />
// The money sources of the 401k as the navbar chips of the ADP pages (owner 2026-11-30: "I still see fidelity accs even if
// I on ADP tab"; decided before: Roth, Pre-tax, Employer match as the filter). A contribution belongs to its source; the
// rows with no source (dividends and earnings, transfers, fees) form one more chip, so any set can be shown. The choice
// is a list of the switched-off chips in the prefs (`adpHidden`), so a source seen for the first time shows
import type { AdpTxn } from '../../shared/adp/mykplan';
import { LEAF_401K, scopeOf, type ScopeNode } from './scope-tree';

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

/** a click on a part chip: only it is shown (as an account chip of Fidelity) */
export const onlySource = (s: AdpSourceChip): AdpSourceChip[] => ADP_SOURCES.filter((x) => x !== s);

// The money sources as `part` chips under the 401k chip of the scope strip (the scope tree plan, 2026-12-03: "Roth,
// Pre-tax, Employer, Earnings stay a filter of the 401k rows, never split the balance"). A part is on while the 401k is
// ticked and the part is not hidden; the rules below keep the ticked leaves and `adpHidden` together

/** a part chip's checkbox: on while the 401k is ticked and the part is shown */
export const partOn = (ticked: ReadonlySet<string>, hidden: readonly AdpSourceChip[], s: AdpSourceChip): boolean => ticked.has(LEAF_401K) && hidden.indexOf(s) < 0;

/** a part chip framed as the choice: it alone is on */
export const partOnly = (ticked: ReadonlySet<string>, hidden: readonly AdpSourceChip[], s: AdpSourceChip): boolean => partOn(ticked, hidden, s) && onlySource(s).every((x) => hidden.indexOf(x) >= 0);

/** what a part chip changes: the ticked leaves and the hidden parts */
export interface PartChange { ticked: Set<string>; hidden: AdpSourceChip[] }

/**
 * The checkbox of a part: with the 401k not ticked it ticks the 401k with only this part; else it flips the part, and
 * the last part switched off takes the 401k away (every part shown again for the next time)
 */
export function flipPart(root: ScopeNode, ticked: ReadonlySet<string>, hidden: readonly AdpSourceChip[], s: AdpSourceChip): PartChange {
  const now = scopeOf(root, ticked);
  if (now.indexOf(LEAF_401K) < 0) return { ticked: new Set(now.concat(LEAF_401K)), hidden: onlySource(s) };
  const next = toggleSource(hidden, s);
  if (next.length === ADP_SOURCES.length) return { ticked: new Set(now.filter((x) => x !== LEAF_401K)), hidden: [] };
  return { ticked: new Set(now), hidden: next };
}

/** a click on a part chip: the 401k ticked (the other ticked leaves stay) with only this part shown */
export function pickPart(root: ScopeNode, ticked: ReadonlySet<string>, s: AdpSourceChip): PartChange {
  const now = scopeOf(root, ticked);
  return { ticked: new Set(now.indexOf(LEAF_401K) < 0 ? now.concat(LEAF_401K) : now), hidden: onlySource(s) };
}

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
