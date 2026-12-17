/// <reference lib="esnext" />
// What a screen is counted on (plan composable-screener, step 1): Positions publishes the securities it shows before any
// filter, with its columns, and the 🔍 panel counts each screen on exactly those rows. The rows of the table and the counter
// both narrow by the Funds and Stocks of the Positions head card first (pref positionsOf, owner 2026-12-16): a screen never
// lists a fund while Funds is off
import type { Position } from '../../shared/model';
import { createStore } from '../../shared/store';
import { evaluateFilterTree, type FilterGroupNode, type FilterRegistry } from '../../shared/filter-tree';
import type { ColumnType, TypedColumn } from '../../shared/typed-columns';
import { ofKind, type Kind } from './derive';
import { buildRegistry, type Need } from './screen-predicates';
import { liveTree } from './screens';

export interface ScreenUniverse { rows: Position[]; typed: TypedColumn<Position>[]; types: Record<string, ColumnType> }

/** the securities Positions shows before any filter, with their columns; null while Positions is not on screen */
export const screenUniverse = createStore<ScreenUniverse | null>(null);

/** the feeds the rules of the tree being edited need (set by ScreenEditor, `[]` on close), so a rule just added can count its securities */
export const editedNeeds = createStore<Need[]>([]);

export interface TreeCount { matched: number; total: number; noData: Array<{ symbol: string; missing: string[] }> }

/** a screen counted on the rows of Positions: `total` the securities left by the head card (`kind`), `matched` the ones the
 * screen lists, `noData` the ones a rule could not check (state missing), with what was missing */
export function countTree(tree: FilterGroupNode, u: ScreenUniverse, label: (key: string) => string, kind: Kind): TreeCount {
  const registry = buildRegistry({ typed: u.typed, types: u.types, label });
  const live = liveTree(tree);
  const rows = ofKind(u.rows, kind);
  const out: TreeCount = { matched: 0, total: rows.length, noData: [] };
  rows.forEach((p) => {
    const r = evaluateFilterTree(live, p, registry);
    if (r.state === 'match') out.matched += 1;
    else if (r.state === 'missing') out.noData.push({ symbol: p.symbol, missing: r.missing });
  });
  return out;
}

/** the rows of the table: the Funds or Stocks of the Positions head card first (pref positionsOf), then the header filters,
 * then the tree; the order is kept */
export function screenRows(rows: Position[], kind: Kind, header: ((p: Position) => boolean) | null, tree: FilterGroupNode | null, registry: FilterRegistry<Position>): Position[] {
  return ofKind(rows, kind).filter((p) => (!header || header(p)) && (!tree || evaluateFilterTree(tree, p, registry).matched));
}

/** the most rows the no-data tooltip names; the rest is one line `more(n)` */
export const NO_DATA_LINES = 20;

/** the lines of the no-data tooltip after its first line: `SYMBOL: metric, metric` per row, the first 20, then `more(n)` */
export function noDataLines(count: TreeCount, more: (n: number) => string): string[] {
  const lines = count.noData.slice(0, NO_DATA_LINES).map((x) => `${x.symbol}: ${x.missing.join(', ')}`);
  if (count.noData.length > NO_DATA_LINES) lines.push(more(count.noData.length - NO_DATA_LINES));
  return lines;
}
