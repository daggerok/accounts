// Several screens run as one (owner 2026-12-16: "run 2 and / or more in the same run"): next to the tree code of
// filter-tree.ts (that file is a verbatim copy of the workspace block, so the new rule lives beside it)
import { MAX_TREE_DEPTH, heightOf, type FilterGroupNode, type FilterNode } from './filter-tree';

/** every node of a tree with a fresh id from the shared counter, so the ids of several trees never meet */
function renumber(node: FilterNode, next: () => string): FilterNode {
  if (node.kind === 'rule') return { ...node, id: next() };
  return { ...node, id: next(), children: node.children.map((c) => renumber(c, next)) };
}

/** the screens' trees under one new root with the operator (ALL = AND, ANY = OR): each tree becomes one sub-group, ids are
 * regenerated (root n0, then n1, n2...). One tree comes back unchanged. The result is a view of its parts, not an edit of them */
export function combineScreens(op: 'AND' | 'OR', trees: readonly FilterGroupNode[]): FilterGroupNode {
  if (trees.length === 1) return trees[0]!;
  let n = 0;
  const next = (): string => `n${n++}`;
  const id = next();
  return { id, kind: 'group', combinator: op, children: trees.map((t) => renumber(t, next)) };
}

/** a tree fits under a combined root when it is one level shorter than the deepest the builder allows */
export const canJoin = (tree: FilterGroupNode): boolean => heightOf(tree) <= MAX_TREE_DEPTH - 1;
