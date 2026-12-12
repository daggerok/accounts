/// <reference lib="esnext" />
// The positions columns the owner picked and their order (owner 2026-11-24, like Fidelity's "Create My View": all
// columns by group on the left, the chosen ones in order on the right). `order` holds the owner's order of keys, `hidden`
// the keys switched off; a column the app adds later and the order does not know yet takes its default place at the end

/** every key once: the owner's order first (known keys only), the rest in their default order */
export function arrange(all: string[], order: string[]): string[] {
  const known = order.filter((k, i) => all.indexOf(k) >= 0 && order.indexOf(k) === i);
  return known.concat(all.filter((k) => known.indexOf(k) < 0));
}

/** the keys the table shows, in order */
export const shownKeys = (all: string[], order: string[], hidden: string[]): string[] => arrange(all, order).filter((k) => hidden.indexOf(k) < 0);

/** `key` moved to index `to` of the list (the index it ends up at) */
export function moveKey(list: string[], key: string, to: number): string[] {
  const rest = list.filter((k) => k !== key);
  rest.splice(Math.max(0, Math.min(to, rest.length)), 0, key);
  return rest;
}

/** the new order after the shown columns were dragged: the shown ones as dragged, the hidden ones keep their order after them */
export const orderAfterDrag = (all: string[], order: string[], hidden: string[], shown: string[]): string[] =>
  shown.concat(arrange(all, order).filter((k) => hidden.indexOf(k) >= 0));

/** `keys` switched on (taken out of hidden) or off (added to it); one column or a whole group */
export const toggleKeys = (hidden: string[], keys: string[], on: boolean): string[] =>
  on ? hidden.filter((k) => keys.indexOf(k) < 0) : hidden.concat(keys.filter((k) => hidden.indexOf(k) < 0));

/**
 * the columns whose short name, full name, hint or group name holds the filter text, any case: the name of a group finds
 * every column of it (owner 2026-12-12: "compounder" found nothing, the word stands only in the names of its two groups).
 * The text is split by spaces: every word must stand in the names, any order (owner 2026-12-12: "comp d" found nothing)
 */
export function filterColumns<T extends { label: string; hint?: string; full?: string; group?: string }>(cols: T[], q: string): T[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return cols;
  return cols.filter((c) => {
    const text = [c.label, c.full, c.hint, c.group].filter(Boolean).join(' ').toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/**
 * A column of the app's own (DRIP and the like) that is switched on goes to the front of the table (owner 2026-11-28:
 * "by default we will be adding them from left ... before all non custom columns, but if needed we can move them"):
 * among the own columns that already stand in a row at the front it takes its default place, and all the other columns
 * keep theirs. `first`: the keys of the own columns. Returns the new order of every key
 */
export function turnOnFirst(all: string[], order: string[], hidden: string[], key: string, first: readonly string[]): string[] {
  const arranged = arrange(all, order).filter((k) => k !== key);
  const shown = arranged.filter((k) => hidden.indexOf(k) < 0);
  let run = 0;
  while (run < shown.length && first.indexOf(shown[run]!) >= 0) run += 1;
  const lead = shown.slice(0, run);
  const at = lead.filter((k) => all.indexOf(k) < all.indexOf(key)).length;
  // the shown column it goes right before: the next own one of the front row, else the first column after that row
  const before = at < lead.length ? lead[at] : shown[run];
  arranged.splice(before === undefined ? arranged.length : arranged.indexOf(before), 0, key);
  return arranged;
}

/**
 * The thin dividers of the table: the indexes of the shown columns (Symbol not counted) that stand on the other side of
 * the border "Our columns" / "Fidelity columns" than the shown column before them, a line on their left (owner
 * 2026-12-07: "no columns at all on table!", "do separate our columns and fidelity coulms"). `ours`: for each shown
 * column in the table's order, whether it is one of ours (any of the topic sections "Our columns: ..." of the columns
 * window); every other column is Fidelity's, so no line between two Fidelity sections or inside our columns. A hidden column is not in the list
 */
export const ourBorders = (ours: readonly boolean[]): number[] =>
  ours.reduce<number[]>((at, o, i) => (i > 0 && o !== ours[i - 1] ? at.concat(i) : at), []);
