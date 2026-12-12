/// <reference lib="esnext" />
// The sections of the columns window fold (owner 2026-12-12): the saved choice is the list of FOLDED group names
// (prefs.columnGroupsClosed), so a new group starts open. While the filter has text every group shown holds a match and
// is open, whatever was saved, until a click folds it for this search only (a temporary override, reset when the text
// changes); the saved list is touched by neither typing nor a click made during a search

/** a click on a group's name: the group is folded if it was open, open if it was folded */
export const toggleGroup = (closed: readonly string[], name: string): string[] =>
  closed.indexOf(name) >= 0 ? closed.filter((g) => g !== name) : closed.concat(name);

/** the temporary choices of one search (in memory only): group name -> open; empty when the filter text changes */
export type SearchOverride = Readonly<Record<string, boolean>>;

/** is the group open: while the filter has text, as the search click left it (open without a click), else unless it was folded */
export const groupOpen = (closed: readonly string[], name: string, filter: string, override: SearchOverride = {}): boolean =>
  filter.trim() !== '' ? override[name] ?? true : closed.indexOf(name) < 0;

/** a click on a group's name: during a search it flips the temporary choice and leaves the saved list alone, else it flips the saved one */
export function clickGroup(closed: readonly string[], override: SearchOverride, name: string, filter: string): { closed: string[]; override: SearchOverride } {
  if (filter.trim() === '') return { closed: toggleGroup(closed, name), override };
  return { closed: closed.slice(), override: { ...override, [name]: !groupOpen(closed, name, filter, override) } };
}

/**
 * The columns window shows our groups in two lists of about the same height (owner 2026-12-12). `sizes`: the number of
 * columns of each group in their order; a group stays whole in one list and the order is kept, so the split is one place:
 * the number of groups in the first list. A group weighs its columns plus its head row; the place with the smallest
 * difference of the two heights wins, the first such place when two tie. With one group or none the second list is empty
 */
export function splitAt(sizes: readonly number[]): number {
  if (sizes.length < 2) return sizes.length;
  const weight = sizes.map((n) => n + 1);
  const total = weight.reduce((a, b) => a + b, 0);
  let best = 1;
  let bestGap = Infinity;
  let left = 0;
  for (let k = 1; k < weight.length; k++) {
    left += weight[k - 1]!;
    const gap = Math.abs(total - 2 * left);
    if (gap < bestGap) { bestGap = gap; best = k; }
  }
  return best;
}

/**
 * Which of the lists the filter is for stay on screen (owner 2026-12-12): with an empty filter all of them; while it has
 * text only the lists that hold a match, the others give their room to the rest. `matches`: the number of found columns of
 * each list. `none`: no list has one, the window then says so instead of showing empty boxes
 */
export function listsShown(filter: string, matches: readonly number[]): { show: boolean[]; none: boolean } {
  if (filter.trim() === '') return { show: matches.map(() => true), none: false };
  const show = matches.map((n) => n > 0);
  return { show, none: !show.some(Boolean) };
}
