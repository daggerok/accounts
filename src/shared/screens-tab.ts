/// <reference lib="esnext" />
// The own screens of the 🔍 panel as rows of the sheet tab `fidelity_screens` (owner 2026-12-14, step 3 of the screens plan: "chosen
// screens kept in Google Sheets"). One row is one screen: `id` (own-1, own-2...), `name`, `rules` = the tree of rules and the sort in one
// JSON cell (a row written before 2026-12-16 has `filters` by column instead of `tree`, read as a flat tree), `show` = the columns the screen turns on, joined by commas. Pure: the viewer's screens-sync.ts does the I/O; only the
// viewer writes this tab (no Fidelity tab has anything to say about it)
import { defineTab, type Cell } from './sheets/tabs';

export interface ScreenRow {
  id: string;
  name: string;
  rules: Record<string, unknown>;
  show?: string;
}

export const SCREENS_TAB = defineTab<ScreenRow>('fidelity_screens', [
  { key: 'name', kind: 'text' },
  { key: 'rules', kind: 'json', empty: '{}' },
  { key: 'show', kind: 'text', optional: true },
], (r) => r.id, 'id');

export const screenCells = (r: ScreenRow): Cell[] => SCREENS_TAB.toRow(r);

const sameCells = (a: readonly Cell[], b: readonly Cell[]): boolean => a.length === b.length && a.every((c, i) => String(c) === String(b[i]));

export interface StoredScreen { row: number; rec: ScreenRow }
export interface ScreensDiff {
  /** rows of the tab whose cells differ from the local screen of the same id */
  updates: { row: number; rec: ScreenRow }[];
  /** rows to blank: a screen deleted here, or a second row of an id */
  clears: number[];
  /** screens the tab does not have yet, in the order of the list */
  appends: ScreenRow[];
  added: number;
  updated: number;
  removed: number;
}

/** what the tab lacks of the local screens (the browser is the master once it has synced): changed cells are updated in place,
 * new ids appended, rows of ids no longer here blanked */
export function diffScreens(stored: readonly StoredScreen[], local: readonly ScreenRow[]): ScreensDiff {
  const diff: ScreensDiff = { updates: [], clears: [], appends: [], added: 0, updated: 0, removed: 0 };
  const byId = new Map<string, StoredScreen>();
  stored.forEach((s) => {
    if (byId.has(s.rec.id)) { diff.clears.push(s.row); return; }
    byId.set(s.rec.id, s);
  });
  const ids = new Set<string>();
  local.forEach((r) => {
    if (ids.has(r.id)) return;
    ids.add(r.id);
    const s = byId.get(r.id);
    if (!s) { diff.appends.push(r); diff.added += 1; } else if (!sameCells(screenCells(s.rec), screenCells(r))) { diff.updates.push({ row: s.row, rec: r }); diff.updated += 1; }
  });
  byId.forEach((s, id) => { if (!ids.has(id)) { diff.clears.push(s.row); diff.removed += 1; } });
  return diff;
}
