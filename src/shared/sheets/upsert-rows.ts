/// <reference lib="esnext" />
// An upsert by id that edits rows in place (review PERF6): the stored rows are read with their row numbers, a record
// whose id is stored goes to its own row only when its cells change, new ids are appended under the last row. Before
// this every balance change read fidelity_balances_daily and wrote all of it back (thousands of rows, each read)
import type { Cell, TabSpec } from './tabs';

export interface RowPlan {
  /** the rows that change, by sheet row number */
  updates: { row: number; cells: Cell[] }[];
  /** new rows, in order, from `appendAt` on */
  appends: Cell[][];
  appendAt: number;
  inserted: number;
  updated: number;
  total: number;
}

const same = (a: Cell[], b: Cell[]): boolean => a.length === b.length && a.every((c, i) => c === b[i]);

/**
 * The edits that bring the stored rows to the stored records merged with `records` (`merge(stored, incoming)`, the
 * last incoming record of an id wins), or null when only a full write keeps the tab right: a new record that sorts
 * before the last stored one (a backfill of history), stored rows out of `sort` order or an id stored twice
 */
export function planUpsert<T>(spec: TabSpec<T>, stored: { row: number; rec: T }[], last: number, records: T[], merge: (stored: T, incoming: T) => T, sort: (a: T, b: T) => number): RowPlan | null {
  const at = new Map<string, number>();
  for (let i = 0; i < stored.length; i++) {
    const id = spec.idOf(stored[i]!.rec);
    if (at.has(id)) return null;
    if (i > 0 && sort(stored[i - 1]!.rec, stored[i]!.rec) > 0) return null;
    at.set(id, i);
  }
  // the incoming records by id, merged among themselves first as upsertById did
  const incoming = new Map<string, T>();
  records.forEach((r) => {
    const id = spec.idOf(r);
    const was = incoming.get(id);
    incoming.set(id, was !== undefined ? merge(was, r) : r);
  });
  const updates: { row: number; cells: Cell[] }[] = [];
  const fresh: T[] = [];
  let updated = 0;
  incoming.forEach((rec, id) => {
    const i = at.get(id);
    if (i === undefined) { fresh.push(rec); return; }
    updated += 1;
    const old = stored[i]!;
    const cells = spec.toRow(merge(old.rec, rec));
    if (!same(cells, spec.toRow(old.rec))) updates.push({ row: old.row, cells });
  });
  fresh.sort(sort);
  const tail = stored.length ? stored[stored.length - 1]!.rec : null;
  if (tail && fresh.length && sort(fresh[0]!, tail) < 0) return null;
  return { updates, appends: fresh.map(spec.toRow), appendAt: last + 1, inserted: fresh.length, updated, total: stored.length + fresh.length };
}
