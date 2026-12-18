/// <reference lib="esnext" />
// The owner's order of accounts and groups, and the Accounts card sorts (split from derive.ts, review TS8)
import type { Account, Dataset } from '../../shared/model';
import { FIDELITY, fidelityLeaf, groupAccounts, groupId } from './scope-tree';
import type { GlUnit } from './gain-loss-parts';

export interface Group { name: string; accounts: Account[]; balance: number }

/** groups in the site's order (the order the accounts came in), as the scope tree groups them (app/scope-tree.ts) */
export function groupsOf(ds: Dataset): Group[] {
  return groupAccounts(ds.accounts).map((g) => ({ ...g, balance: g.accounts.reduce((s, a) => s + (a.balance ?? 0), 0) }));
}

// the key of a group chip in the scope tree ('group:fidelity/<name>'), for the owner's order of groups
const GROUP_KEY = groupId(FIDELITY, '');

/**
 * A chip dropped before another of its parent (a drag or Alt+arrows on the strip) as the owner's order to keep: accounts
 * within their group (`accountOrder`), groups as a whole (`groupOrder`); null for chips that do not move together
 */
export function moveChip(ds: Dataset, moved: string, target: string): { accountOrder: string[] } | { groupOrder: string[] } | null {
  const leaf = fidelityLeaf('');
  if (moved.startsWith(leaf) && target.startsWith(leaf)) return { accountOrder: moveAccount(ds.accounts, moved.slice(leaf.length), target.slice(leaf.length)) };
  if (moved.startsWith(GROUP_KEY) && target.startsWith(GROUP_KEY)) return { groupOrder: moveGroup(groupsOf(ds).map((g) => g.name), moved.slice(GROUP_KEY.length), target.slice(GROUP_KEY.length)) };
  return null;
}

/**
 * The owner's own order (owner 2026-11-24): groups move as a whole with their accounts, accounts move inside their
 * group; accounts in `order` come by its index, the rest keep the site's order after them
 */
export function orderAccounts(ds: Dataset, order: string[], groupOrder: string[] = []): Dataset {
  if (!order.length && !groupOrder.length) return ds;
  // groups: the owner's order first (dragged as a whole), the rest by their first account on the site
  const siteRank = new Map<string, number>();
  ds.accounts.forEach((a, i) => { if (!siteRank.has(a.group)) siteRank.set(a.group, i); });
  const groupRank = new Map<string, number>();
  siteRank.forEach((r, g) => { const i = groupOrder.indexOf(g); groupRank.set(g, i < 0 ? groupOrder.length + r : i); });
  const at = (a: Account) => { const i = order.indexOf(a.number); return i < 0 ? order.length + ds.accounts.indexOf(a) : i; };
  const accounts = ds.accounts.slice().sort((a, b) => (groupRank.get(a.group)! - groupRank.get(b.group)!) || at(a) - at(b));
  return { ...ds, accounts };
}

/** drop group `moved` right before group `target`; the new full order of group names */
export function moveGroup(groups: string[], moved: string, target: string): string[] {
  const list = groups.filter((g) => g !== moved);
  const i = list.indexOf(target);
  list.splice(i < 0 ? list.length : i, 0, moved);
  return list;
}

/** drop `moved` right before `target` and return the new full order of account numbers */
export function moveAccount(accounts: Account[], moved: string, target: string): string[] {
  const list = accounts.map((a) => a.number).filter((n) => n !== moved);
  const i = list.indexOf(target);
  list.splice(i < 0 ? list.length : i, 0, moved);
  return list;
}

/**
 * One step of `id` among `order` (the accounts of a group, or the groups) as a drop for moveAccount and moveGroup, which
 * put `moved` right before `target`: a step left drops it before its left neighbour, a step right drops the right
 * neighbour before it. null at either end or for an id not in the list
 */
export function stepMove(order: string[], id: string, step: -1 | 1): [moved: string, target: string] | null {
  const i = order.indexOf(id);
  if (i < 0) return null;
  const other = order[i + step];
  if (other === undefined) return null;
  return step < 0 ? [id, other] : [other, id];
}

export const ACCOUNT_SORTS = ['mine', 'value', 'todayUsd', 'todayPct', 'totalUsd', 'totalPct', 'beta'] as const;

export type AccountSort = (typeof ACCOUNT_SORTS)[number];

/** the unit a gain column shows last, at its right edge (app/gain-loss-parts.ts): the sorted one when the card is sorted
 * by that column's $ or %, else the usual "$ (%)" (owner 2026-12-17: "if we sort by $ then ... (+4.86%) +$3651.39") */
export function glLastOf(sort: AccountSort, column: 'daily' | 'total'): GlUnit {
  return sort === (column === 'daily' ? 'todayUsd' : 'totalUsd') ? 'usd' : 'pct';
}

/**
 * The Accounts card order (owner 2026-11-23): by value, or by today's or total P&L in $ or %; largest first. By beta
 * (owner 2026-11-27: "additional sort order called Beta or its symbol"): `betaOf` gives an account's beta, the largest
 * first, an account without one last
 */
export function sortAccounts(accounts: Account[], by: AccountSort, betaOf: (number: string) => number | undefined = () => undefined): Account[] {
  if (by === 'mine') return accounts.slice(); // the order of the accounts bar
  const v = (a: Account): number => (by === 'beta' ? betaOf(a.number) : by === 'value' ? a.balance : by === 'todayUsd' ? a.todayGl : by === 'todayPct' ? a.todayGlPct : by === 'totalUsd' ? a.totalGl : a.totalGlPct) ?? -Infinity;
  return accounts.slice().sort((a, b) => v(b) - v(a));
}
