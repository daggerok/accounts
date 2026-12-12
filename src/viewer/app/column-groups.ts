/// <reference lib="esnext" />
// The sections of the columns window fold (owner 2026-12-12): the saved choice is the list of FOLDED group names
// (prefs.columnGroupsClosed), so a new group starts open. While the filter has text every group shown holds a match and
// is open, whatever was saved; the saved list is not touched by typing

/** a click on a group's name: the group is folded if it was open, open if it was folded */
export const toggleGroup = (closed: readonly string[], name: string): string[] =>
  closed.indexOf(name) >= 0 ? closed.filter((g) => g !== name) : closed.concat(name);

/** is the group open: always while the filter has text, else unless it was folded */
export const groupOpen = (closed: readonly string[], name: string, filter: string): boolean =>
  filter.trim() !== '' || closed.indexOf(name) < 0;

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
