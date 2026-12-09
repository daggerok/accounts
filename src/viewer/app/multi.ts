/// <reference lib="esnext" />
// A set of chips several of which can be on at once (owner 2026-12-01 for the time spans, 2026-12-03 for the chart
// intervals: "is it possible to change this option to multiselection?"): the rules of every such set, the chips
// themselves are ui/MultiPills.tsx. The ones on always come in the set's own order; none on shows every item

/** a saved choice back to items in the set's order: anything else is dropped, no saved list is every item */
export const asSome = <T>(x: unknown, of: readonly T[]): T[] => (Array.isArray(x) ? of.filter((s) => x.indexOf(s) >= 0) : of.slice());

/** a click on a chip: on -> off, off -> on, the result in the set's order */
export const toggleIn = <T>(on: readonly T[], x: T, of: readonly T[]): T[] => of.filter((s) => (s === x ? on.indexOf(s) < 0 : on.indexOf(s) >= 0));

/** the items drawn: the chosen ones, or every item when none is chosen */
export const shownIn = <T>(on: readonly T[], of: readonly T[]): T[] => (on.length ? of.filter((s) => on.indexOf(s) >= 0) : of.slice());

// The same set kept in the order it was picked (the chart intervals, owner 2026-12-03: "if I clicked D and M then I will
// see first D and then M chart"): the chips stay in the set's order, what they show follows the clicks

/** a saved choice in the order it was picked: unknown items and repeats are dropped, no saved list is every item */
export const asPicked = <T>(x: unknown, of: readonly T[]): T[] =>
  (Array.isArray(x) ? (x.filter((s, i) => of.indexOf(s as T) >= 0 && x.indexOf(s) === i) as T[]) : of.slice());

/** a click on a chip: an item on goes off, an item off joins the end */
export const togglePicked = <T>(on: readonly T[], x: T): T[] => (on.indexOf(x) >= 0 ? on.filter((s) => s !== x) : on.concat([x]));

/** the items drawn: the picked ones in the order picked, or every item in the set's order when none is picked */
export const shownPicked = <T>(on: readonly T[], of: readonly T[]): T[] => (on.length ? on.slice() : of.slice());

/** how a chip on a track joins its neighbours that are on too: one raised thumb over the whole run of them */
export type Joint = 'off' | 'one' | 'start' | 'mid' | 'end';
export const jointOf = (on: readonly boolean[], i: number): Joint =>
  (!on[i] ? 'off' : on[i - 1] ? (on[i + 1] ? 'mid' : 'end') : on[i + 1] ? 'start' : 'one');
