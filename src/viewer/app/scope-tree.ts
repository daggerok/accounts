/// <reference lib="esnext" />
// The scope as ONE tree (owner 2026-12-03: "I want to somehow effectively see All group ... then this will have two other
// sub groups: Fidelity and ADP"; "convenient to do such separation and aggregation by groups or custom subgroups or
// accounts selection"): All -> source (Fidelity, ADP) -> group -> account. No group in a group; a group lives in one
// source, a mix of sources is made by ticking (owner: "yes if these accounts were selected simultaneously").
// The scope is the set of ticked leaves; nothing ticked shows the same as everything ticked (owner 2026-11-24). Every
// function here is pure and never changes the tree or the set it is given
import { shelterOf, type Shelter } from '../../shared/tax';
import { t } from './i18n';
import { FIDELITY_LEAF, LEAF_401K, LEAF_PAY } from './pages';

export { FIDELITY_LEAF, LEAF_401K, LEAF_PAY };
export type NodeKind = 'all' | 'source' | 'group' | 'account';
export interface ScopeNode {
  id: string; // 'all', 'fidelity', 'adp', 'group:fidelity/<name>', or a leaf: 'fidelity:<number>', 'adp:401k', 'adp:pay'
  kind: NodeKind;
  name: string; // the full name: the tooltip, the cards, a screen reader
  short?: string; // the chip's label where the full name repeats its parent ("401k" under ADP)
  shelter?: Shelter | null; // a leaf: how its earnings are taxed (shared/tax.ts), null = taxable
  kids?: ScopeNode[];
}

export const ROOT = 'all';
export const FIDELITY = 'fidelity';
export const ADP = 'adp';
export const fidelityLeaf = (number: string): string => `${FIDELITY_LEAF}${number}`;
export const groupId = (source: string, name: string): string => `group:${source}/${name}`;

/** the accounts by their group, the groups in the order their first account comes, the accounts in their own order */
export function groupAccounts<T extends { group: string }>(accounts: readonly T[]): Array<{ name: string; accounts: T[] }> {
  const out: Array<{ name: string; accounts: T[] }> = [];
  accounts.forEach((a) => {
    let g = out.find((x) => x.name === a.group);
    if (!g) { g = { name: a.group, accounts: [] }; out.push(g); }
    g.accounts.push(a);
  });
  return out;
}

export interface TreeWords { all: string; allShort?: string; fidelity: string; adp: string; k401: string; k401Short: string; pay: string; payShort: string }
export const TREE_WORDS: TreeWords = { all: 'All accounts', fidelity: 'Fidelity', adp: 'ADP', k401: 'ADP mykplan 401k', k401Short: '401k', pay: 'ADP Workforce', payShort: 'Work' };
/**
 * The words of the strip in the chosen language: short labels on the chips (owner 2026-12-03: the root "All", "All ->
 * ADP: 401k and Work"), the full names in the tooltips, for a screen reader and on the cards
 */
export const treeWords = (): TreeWords => ({ all: t('All accounts'), allShort: t('All'), fidelity: t('Fidelity'), adp: t('ADP'), k401: t('ADP mykplan 401k'), k401Short: t('401k'), pay: t('ADP Workforce'), payShort: t('Work') });

/**
 * The tree of what has data: the Fidelity accounts (in the owner's order) by their groups, the ADP 401k and the ADP pay
 * when read. A source with nothing read is left out; All is always there
 */
export function buildTree(have: { fidelity: ReadonlyArray<{ number: string; name: string; group: string; type?: string }>; k401?: boolean; pay?: boolean }, words: TreeWords = TREE_WORDS): ScopeNode {
  const kids: ScopeNode[] = [];
  if (have.fidelity.length) {
    kids.push({ id: FIDELITY, kind: 'source', name: words.fidelity, kids: groupAccounts(have.fidelity).map((g) => ({
      id: groupId(FIDELITY, g.name), kind: 'group' as const, name: g.name,
      kids: g.accounts.map((a) => ({ id: fidelityLeaf(a.number), kind: 'account' as const, name: a.name, shelter: shelterOf(a) })),
    })) });
  }
  const adp: ScopeNode[] = [];
  if (have.k401) adp.push({ id: LEAF_401K, kind: 'account', name: words.k401, short: words.k401Short, shelter: 'deferred' });
  if (have.pay) adp.push({ id: LEAF_PAY, kind: 'account', name: words.pay, short: words.payShort, shelter: null });
  if (adp.length) kids.push({ id: ADP, kind: 'source', name: words.adp, kids: adp });
  return { id: ROOT, kind: 'all', name: words.all, ...(words.allShort ? { short: words.allShort } : {}), kids };
}

/** the leaf ids under a node, in the tree's order (a leaf: itself) */
export const leavesOf = (node: ScopeNode): string[] => (node.kids ? node.kids.reduce<string[]>((all, k) => all.concat(leavesOf(k)), []) : [node.id]);

/** the nodes from the root down to `id`, both ends included; null when it is not in the tree */
export function pathTo(root: ScopeNode, id: string): ScopeNode[] | null {
  if (root.id === id) return [root];
  for (const k of root.kids ?? []) {
    const p = pathTo(k, id);
    if (p) return [root].concat(p);
  }
  return null;
}
export const nodeOf = (root: ScopeNode, id: string): ScopeNode | null => { const p = pathTo(root, id); return p ? p[p.length - 1]! : null; };
export const parentOf = (root: ScopeNode, id: string): ScopeNode | null => { const p = pathTo(root, id); return p && p.length > 1 ? p[p.length - 2]! : null; };

/** the ticked leaves that are in the tree, in the tree's order: the scope as it is kept */
export const scopeOf = (root: ScopeNode, shown: ReadonlySet<string>): string[] => leavesOf(root).filter((x) => shown.has(x));

/** the leaves whose numbers are shown: the ticked ones, or every one when none is ticked (owner 2026-11-24) */
export function shownLeaves(root: ScopeNode, shown: ReadonlySet<string>): string[] {
  const some = scopeOf(root, shown);
  return some.length ? some : leavesOf(root);
}

/** a click on an account (or a chip that stands for one leaf): only it */
export const onlyNode = (root: ScopeNode, id: string): Set<string> => { const n = nodeOf(root, id); return new Set(n ? leavesOf(n) : []); };

/**
 * The checkbox of All, a source or a group (owner 2026-12-03, toggleGroup generalised): when the shown set is exactly a
 * larger node above it chosen whole -> only this node (All + tick Investment -> Investment); else this node chosen whole
 * -> it is taken away; else it is added whole. All itself: everything ticked -> nothing, else everything
 */
export function toggleNode(root: ScopeNode, shown: ReadonlySet<string>, id: string): Set<string> {
  const now = scopeOf(root, shown);
  const path = pathTo(root, id);
  if (!path) return new Set(now);
  const mine = leavesOf(path[path.length - 1]!);
  if (id === root.id) return new Set(now.length === mine.length ? [] : mine);
  const isShown = (x: string) => shown.has(x);
  const wholeAbove = path.slice(0, -1).some((a) => { const l = leavesOf(a); return l.length > mine.length && l.length === now.length && l.every(isShown); });
  if (wholeAbove) return new Set(mine);
  if (mine.every(isShown)) return new Set(now.filter((x) => mine.indexOf(x) < 0));
  return new Set(now.concat(mine.filter((x) => !isShown(x))));
}

/** the checkbox of an account (owner 2026-11-23: "only Elena and Elena ROTH IRA"): adds or removes that one */
export function toggleLeaf(root: ScopeNode, shown: ReadonlySet<string>, id: string): Set<string> {
  const now = scopeOf(root, shown);
  if (now.indexOf(id) >= 0) return new Set(now.filter((x) => x !== id));
  return leavesOf(root).indexOf(id) >= 0 ? new Set(now.concat(id)) : new Set(now);
}

/**
 * The chips framed as chosen (owner 2026-12-03: "we want to select most responsible group"): the highest node whose leaves
 * are all ticked and whose parent's are not. Nothing ticked: no frame
 */
export function framedNodes(root: ScopeNode, shown: ReadonlySet<string>): Set<string> {
  const out = new Set<string>();
  if (!scopeOf(root, shown).length) return out;
  const walk = (n: ScopeNode) => {
    const l = leavesOf(n);
    if (!l.length) return;
    if (l.every((x) => shown.has(x))) out.add(n.id);
    else (n.kids ?? []).forEach(walk);
  };
  walk(root);
  return out;
}

/** the checkbox of a node: ticked when all its leaves are, partly when some are */
export function checkState(node: ScopeNode, shown: ReadonlySet<string>): { checked: boolean; mixed: boolean } {
  const l = leavesOf(node);
  const n = l.filter((x) => shown.has(x)).length;
  return { checked: l.length > 0 && n === l.length, mixed: n > 0 && n < l.length };
}

/**
 * The name of what is shown, the Balance card's title (owner 2026-11-24): nothing or everything = All's name; one account
 * = its name; one whole source or group = its name; up to three accounts = their names joined by " + "; more = a count
 */
export function scopeTitle(root: ScopeNode, shown: ReadonlySet<string>, count: (n: number) => string): string {
  const leaves = shownLeaves(root, shown);
  const all = leavesOf(root);
  if (leaves.length === all.length) return root.name;
  const name = (id: string) => nodeOf(root, id)?.name ?? id;
  if (leaves.length === 1) return name(leaves[0]!);
  const framed = Array.from(framedNodes(root, new Set(leaves)));
  if (framed.length === 1) return name(framed[0]!);
  return leaves.length <= 3 ? leaves.map(name).join(' + ') : count(leaves.length);
}

/**
 * A level with one child is one chip (owner 2026-12-03: "ADP 401k"; with Workforce pay it becomes ADP -> 401k, Work):
 * All with one source draws that source's children itself, a source with one account is drawn as that account. The
 * children drawn under a chip
 */
export function chipKids(root: ScopeNode, node: ScopeNode): ScopeNode[] {
  const kids = node.kids ?? [];
  if (node.id === root.id && kids.length === 1 && kids[0]!.kind === 'source') return chipKids(root, kids[0]!);
  return kids.map((k) => (k.kind === 'source' && k.kids?.length === 1 && !k.kids[0]!.kids ? k.kids[0]! : k));
}

/**
 * The label of a chip: the short label under its parent (the full name repeats it: "401k" under ADP), and the source's
 * name with it when the account is alone in its source and stands for it ("ADP 401k"); else the full name
 */
export function chipLabel(root: ScopeNode, id: string): string {
  const node = nodeOf(root, id);
  if (!node) return id;
  if (!node.short) return node.name;
  const parent = parentOf(root, id);
  const lone = !node.kids && parent?.kind === 'source' && parent.kids?.length === 1;
  return lone ? `${parent!.name} ${node.short}` : node.short;
}

/** a kept scope whose leaves are gone (an account closed, another browser): only the leaves still there; none = everything */
export const validScope = (root: ScopeNode, shown: ReadonlySet<string>): Set<string> => new Set(scopeOf(root, shown));

/**
 * The kept scope (`Prefs.scope`) as ticked leaves. It holds leaf ids; a node id there stands for all its leaves (an
 * address `#summary/fidelity` or a choice kept before the tree names a node before its leaves are read), so the next
 * tick writes leaves. Ids not in the tree (an account closed, a source not read here) are left out
 */
export function tickedOf(root: ScopeNode, ids: readonly string[]): Set<string> {
  const want = new Set<string>();
  ids.forEach((id) => { const n = nodeOf(root, id); if (n) leavesOf(n).forEach((l) => want.add(l)); });
  return new Set(scopeOf(root, want));
}

/**
 * The scope kept before the tree ('all', 'none', 'group:<name>', 'account:<number>', 'set:<n>,<n>') as node ids for
 * tickedOf: 'all' the root, 'none' nothing, a group its node, an account or a set their leaves
 */
export function oldScopeIds(scope: string): string[] {
  if (scope === 'all') return [ROOT];
  if (scope.startsWith('group:')) return [groupId(FIDELITY, scope.slice(6))];
  if (scope.startsWith('account:')) return [fidelityLeaf(scope.slice(8))];
  if (scope.startsWith('set:')) return scope.slice(4).split(',').filter(Boolean).map(fidelityLeaf);
  return [];
}

/** the scope kept before the tree as ticked leaves: 'all' ticks every leaf, 'none' none, a group its accounts, an account itself */
export const migrateScope = (root: ScopeNode, scope: string): Set<string> => tickedOf(root, oldScopeIds(scope));

/** a fold key that is a node id already: All, a source, a group or a leaf (`group:...`, `fidelity:...`, `adp:...`) */
const isNodeId = (c: string): boolean => c === ROOT || c === FIDELITY || c === ADP || c.indexOf(':') >= 0;
/**
 * The folded chips kept before the tree (`Prefs.collapsed`: '*' for All, Fidelity's group names) as node ids. Node ids
 * stay as they are, so a list holding both (the tree's ids, then the old keys the app of before added after the revert of
 * PR 448) is moved over in one go, each id once
 */
export const migrateFolded = (collapsed: readonly string[]): string[] => Array.from(new Set(collapsed.map((c) => (c === '*' ? ROOT : isNodeId(c) ? c : groupId(FIDELITY, c)))));

/**
 * A click on the root or a group chip as a button (owner 2026-11-24): folds or unfolds it, the selection stays. The root
 * unfolds everything (every chip open again) or folds everything; another chip folds only its own children
 */
export function toggleFolded(collapsed: readonly string[], id: string): string[] {
  if (id === ROOT) return collapsed.length ? [] : [ROOT];
  return collapsed.indexOf(id) >= 0 ? collapsed.filter((c) => c !== id) : collapsed.concat(id);
}

/** the scope words an address may carry (app/route.ts): All, one whole source */
export type ScopeWord = 'all' | 'fidelity' | 'adp';
/**
 * The scope as an address word: 'all' for nothing or every leaf ticked, a source's id when exactly its leaves are ticked,
 * else null (a custom choice stays out of the address: never an account number or a group name). A kept scope that is
 * one such word already says it before the tree is read
 */
export function scopeWord(root: ScopeNode, ids: readonly string[]): ScopeWord | null {
  if (!ids.length || (ids.length === 1 && ids[0] === ROOT)) return 'all';
  if (ids.length === 1 && (ids[0] === FIDELITY || ids[0] === ADP)) return ids[0];
  const ticked = scopeOf(root, tickedOf(root, ids));
  const all = leavesOf(root);
  if (ticked.length === all.length) return 'all';
  const exactly = (id: string) => { const n = nodeOf(root, id); const l = n ? leavesOf(n) : []; return l.length === ticked.length && l.every((x, i) => x === ticked[i]); };
  return exactly(FIDELITY) ? 'fidelity' : exactly(ADP) ? 'adp' : null;
}

/** the shown leaves as their nodes (id and shelter), for the facts of the pages (app/pages.ts pageFacts) */
export const leafNodes = (root: ScopeNode, ids: readonly string[]): ScopeNode[] => ids.map((id) => nodeOf(root, id)).filter((n): n is ScopeNode => !!n);
