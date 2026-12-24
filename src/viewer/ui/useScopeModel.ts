/// <reference lib="esnext" />
import { useMemo } from 'react';
import type { Account, Dataset } from '../../shared/model';
import type { AdpStore } from '../../shared/adp/mykplan';
import { ADP_SOURCES } from '../app/adp-sources';
import { t } from '../app/i18n';
import { pageFacts } from '../app/pages';
import type { Prefs } from '../app/prefs';
import { FIDELITY_LEAF, LEAF_401K, buildTree, leafNodes, scopeOf, shownLeaves, tickedOf, treeWords } from '../app/scope-tree';
import { useMemoWords } from './memoWords';

// one empty list for no data, so the screens below see the same accounts from draw to draw
const NO_ACCOUNTS: Account[] = [];
/** the Fidelity accounts among some leaves, in the owner's order (no leaf of Fidelity: none) */
export const accountsOf = (accounts: Account[], leaves: ReadonlySet<string>): Account[] => accounts.filter((a) => leaves.has(`${FIDELITY_LEAF}${a.number}`));

/**
 * The scope tree of what is read (owner 2026-12-03: "All group ... two other sub groups: Fidelity and ADP"), the strip's
 * words in the chosen language, the kept scope as ticked leaves, the pages with data under it, and the three strips
 * (the tree, the Fidelity part of a reference copy, the money sources of the 401k). Moved out of App (review RE5).
 */
export function useScopeModel(ds: Dataset | null, adp: AdpStore | null, pay: boolean, pr: Pick<Prefs, 'scope' | 'adpHidden'>, language: string, closed?: ReadonlySet<string>) {
  const words = useMemoWords(() => treeWords(), [language]);
  const k401 = !!adp;
  // All -> ADP -> 401k, Work once the Workforce pay is read (the plan: "with Workforce pay it becomes ADP -> 401k, Pay")
  const tree = useMemo(() => buildTree({ fidelity: ds?.accounts ?? NO_ACCOUNTS, k401, pay }, words), [ds, k401, pay, words]);
  const ticked = useMemo(() => tickedOf(tree, pr.scope), [tree, pr.scope]);
  // the audit in ⚙️ Settings follows the same boxes (ui/ActionAudit.tsx)
  const auditScope = useMemo(() => ({ tree, ticked: Array.from(ticked) }), [tree, ticked]);
  const leaves = useMemo(() => shownLeaves(tree, ticked), [tree, ticked]);
  const leafKey = leaves.join(',');
  // the pages with data under the scope, in the table's order (app/pages.ts)
  const facts = useMemo(() => pageFacts(leafNodes(tree, leaves), closed), [tree, leafKey, closed]);
  // nothing ticked shows the same as everything ticked (owner 2026-11-24): the boxes stay clear, the numbers are all.
  // Kept from draw to draw, so a new list does not make Summary and Positions work every number out again
  const shownSet = useMemo(() => new Set(leaves), [leafKey]);
  const accounts = useMemo(() => (ds ? accountsOf(ds.accounts, shownSet) : NO_ACCOUNTS), [ds, shownSet]);
  // a reference copy of a Fidelity page has its own strip of today: the Fidelity accounts only, the Fidelity part of the
  // same scope (the rest of the scope stays as it is)
  const fidTree = useMemo(() => buildTree({ fidelity: ds?.accounts ?? NO_ACCOUNTS }, { ...words, allShort: undefined }), [ds, words]);
  const fidTicked = useMemo(() => new Set(scopeOf(fidTree, ticked)), [fidTree, ticked]);
  const refAccounts = useMemo(() => (ds ? (fidTicked.size ? accountsOf(ds.accounts, fidTicked) : ds.accounts) : NO_ACCOUNTS), [ds, fidTicked]);
  // the reference copies of the ADP pages keep their strip of today: All sources and the money sources of the 401k
  const adpTree = useMemoWords(() => buildTree({ fidelity: NO_ACCOUNTS, k401: true }, { ...words, all: t('All sources'), allShort: undefined }), [words]);
  const adpTicked = useMemo(() => new Set(pr.adpHidden.length < ADP_SOURCES.length ? [LEAF_401K] : []), [pr.adpHidden]);
  return { words, k401, tree, ticked, auditScope, leaves, facts, accounts, fidTree, fidTicked, refAccounts, adpTree, adpTicked };
}
