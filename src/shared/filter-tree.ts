/// <reference lib="esnext" />
// Copied verbatim from the workspace block .claude/tools/etfs/ui-std/filter-tree.ts; only the export lines at the end
// are added. Change the block there first, then copy it here again
// (pattern: .claude/docs/patterns/filter-tree/README.md)
// =========================================================================
// Filter tree: screens as a tree of rules with AND, OR and ! (pure, no DOM, no imports)
// Pattern: .claude/docs/patterns/filter-tree/README.md. Never edit a copy: change this block and copy it again.
// A copy adds its own export line (see the pattern page).
// =========================================================================

type FilterParams = Record<string, string | number | boolean>;
type FilterRuleNode = { id: string; kind: 'rule'; predicateKey: string; negated?: boolean; params?: FilterParams };
type FilterGroupNode = { id: string; kind: 'group'; combinator: 'AND' | 'OR'; negated?: boolean; children: FilterNode[] };
type FilterNode = FilterRuleNode | FilterGroupNode;
type RuleState = 'match' | 'fail' | 'missing' | 'skip';
type RuleResult = { state: RuleState; missing?: string[] };
type PredicateDefinition<T> = { key: string; label: string; supported: boolean; reason?: string; evaluate: (item: T, params: FilterParams) => RuleResult };
type FilterRegistry<T> = Record<string, PredicateDefinition<T>>;
type TreeResult = { matched: boolean; state: 'match' | 'fail' | 'missing'; matchedRuleIds: string[]; failedRuleIds: string[]; missingDataRuleIds: string[]; missing: string[] };

const FILTER_TREE_VERSION = 1;
const MAX_TREE_DEPTH = 3; // the root group is depth 1
const MAX_TREE_NODES = 200;

type TreeCollector = { matched: string[]; failed: string[]; missingIds: string[]; missingTexts: string[][] };

function negateState(state: RuleState): RuleState {
  if (state === 'match') return 'fail';
  if (state === 'fail') return 'match';
  return state;
}

function evaluateTreeNode<T>(node: FilterNode, item: T, registry: FilterRegistry<T>, acc: TreeCollector): RuleState {
  if (node.kind === 'rule') {
    let result: RuleResult;
    if (!Object.prototype.hasOwnProperty.call(registry, node.predicateKey)) {
      result = { state: 'missing', missing: ['unknown rule: ' + node.predicateKey] };
    } else {
      const def = registry[node.predicateKey];
      result = def.supported ? def.evaluate(item, node.params ? node.params : {}) : { state: 'missing', missing: [def.reason !== undefined ? def.reason : def.label] };
    }
    const state = node.negated ? negateState(result.state) : result.state;
    if (state === 'match') acc.matched.push(node.id);
    else if (state === 'fail') acc.failed.push(node.id);
    else if (state === 'missing') {
      acc.missingIds.push(node.id);
      acc.missingTexts.push(result.missing ? result.missing : []);
    }
    return state;
  }
  const isAnd = node.combinator === 'AND';
  let counted = 0;
  let hasMissing = false;
  let decided = false;
  for (let i = 0; i < node.children.length; i++) {
    const state = evaluateTreeNode(node.children[i], item, registry, acc);
    if (state === 'skip') continue;
    counted++;
    if (state === 'missing') hasMissing = true;
    else if (isAnd ? state === 'fail' : state === 'match') {
      decided = true;
      break;
    }
  }
  let own: RuleState;
  if (counted === 0) own = 'skip';
  else if (decided) own = isAnd ? 'fail' : 'match';
  else if (hasMissing) own = 'missing';
  else own = isAnd ? 'match' : 'fail';
  return node.negated ? negateState(own) : own;
}

function evaluateFilterTree<T>(root: FilterGroupNode, item: T, registry: FilterRegistry<T>): TreeResult {
  const acc: TreeCollector = { matched: [], failed: [], missingIds: [], missingTexts: [] };
  const rootState = evaluateTreeNode(root, item, registry, acc);
  const state: 'match' | 'fail' | 'missing' = rootState === 'skip' ? 'match' : rootState;
  const missing: string[] = [];
  for (let i = 0; i < acc.missingTexts.length; i++) {
    for (let j = 0; j < acc.missingTexts[i].length; j++) {
      if (missing.indexOf(acc.missingTexts[i][j]) < 0) missing.push(acc.missingTexts[i][j]);
    }
  }
  return { matched: state === 'match', state, matchedRuleIds: acc.matched, failedRuleIds: acc.failed, missingDataRuleIds: acc.missingIds, missing };
}

function emptyTree(id: string): FilterGroupNode {
  return { id, kind: 'group', combinator: 'AND', children: [] };
}

function findNode(root: FilterGroupNode, id: string): FilterNode | null {
  return findIn(root, id);
}

function findIn(node: FilterNode, id: string): FilterNode | null {
  if (node.id === id) return node;
  if (node.kind === 'group') {
    for (let i = 0; i < node.children.length; i++) {
      const found = findIn(node.children[i], id);
      if (found) return found;
    }
  }
  return null;
}

function depthIn(group: FilterGroupNode, id: string, depth: number): number {
  if (group.id === id) return depth;
  for (let i = 0; i < group.children.length; i++) {
    const child = group.children[i];
    if (child.kind === 'rule') {
      if (child.id === id) return depth;
    } else {
      const found = depthIn(child, id, depth + 1);
      if (found > 0) return found;
    }
  }
  return 0;
}

function depthOf(root: FilterGroupNode, id: string): number {
  return depthIn(root, id, 1);
}

function heightOf(node: FilterNode): number {
  if (node.kind === 'rule') return 0;
  let tallest = 0;
  for (let i = 0; i < node.children.length; i++) {
    const h = heightOf(node.children[i]);
    if (h > tallest) tallest = h;
  }
  return 1 + tallest;
}

function countRules(node: FilterNode): number {
  if (node.kind === 'rule') return 1;
  let total = 0;
  for (let i = 0; i < node.children.length; i++) total += countRules(node.children[i]);
  return total;
}

function flattenRules(node: FilterNode): FilterRuleNode[] {
  if (node.kind === 'rule') return [node];
  let rules: FilterRuleNode[] = [];
  for (let i = 0; i < node.children.length; i++) rules = rules.concat(flattenRules(node.children[i]));
  return rules;
}

function largestNodeNumber(node: FilterNode): number {
  let largest = 0;
  const m = /^n(\d+)$/.exec(node.id);
  if (m) largest = parseInt(m[1], 10);
  if (node.kind === 'group') {
    for (let i = 0; i < node.children.length; i++) {
      const n = largestNodeNumber(node.children[i]);
      if (n > largest) largest = n;
    }
  }
  return largest;
}

function newNodeId(root: FilterGroupNode): string {
  return 'n' + (largestNodeNumber(root) + 1);
}

// Replaces the node with this id by fn(node); every group above it is copied, the rest is shared. The same object comes back when nothing changed
function replaceIn(node: FilterNode, id: string, fn: (n: FilterNode) => FilterNode): FilterNode {
  if (node.id === id) return fn(node);
  if (node.kind !== 'group') return node;
  let changed = false;
  const children: FilterNode[] = [];
  for (let i = 0; i < node.children.length; i++) {
    const child = replaceIn(node.children[i], id, fn);
    if (child !== node.children[i]) changed = true;
    children.push(child);
  }
  return changed ? { ...node, children } : node;
}

function updateTree(root: FilterGroupNode, id: string, fn: (n: FilterNode) => FilterNode): FilterGroupNode {
  const result = replaceIn(root, id, fn);
  return result.kind === 'group' ? result : root;
}

function canAddGroup(root: FilterGroupNode, groupId: string): boolean {
  const node = findNode(root, groupId);
  return node !== null && node.kind === 'group' && depthOf(root, groupId) < MAX_TREE_DEPTH;
}

function canWrap(root: FilterGroupNode, id: string): boolean {
  if (id === root.id) return false;
  const node = findNode(root, id);
  if (!node) return false;
  const depth = depthOf(root, id);
  const groupDepth = node.kind === 'group' ? depth - 1 : depth;
  // the new AND group takes one level, the node keeps its own height under it (a rule is 1 in all, a group 1 + its height)
  return groupDepth + 1 + heightOf(node) <= MAX_TREE_DEPTH;
}

function addRule(root: FilterGroupNode, groupId: string, rule: FilterRuleNode): FilterGroupNode {
  return updateTree(root, groupId, (n) => (n.kind === 'group' ? { ...n, children: n.children.concat([rule]) } : n));
}

function addGroup(root: FilterGroupNode, groupId: string, group: FilterGroupNode): FilterGroupNode {
  if (!canAddGroup(root, groupId)) return root;
  return updateTree(root, groupId, (n) => (n.kind === 'group' ? { ...n, children: n.children.concat([group]) } : n));
}

function removeIn(group: FilterGroupNode, id: string): FilterGroupNode {
  let changed = false;
  const children: FilterNode[] = [];
  for (let i = 0; i < group.children.length; i++) {
    const child = group.children[i];
    if (child.id === id) {
      changed = true;
      continue;
    }
    if (child.kind === 'group') {
      const inner = removeIn(child, id);
      if (inner !== child) changed = true;
      children.push(inner);
    } else {
      children.push(child);
    }
  }
  return changed ? { ...group, children } : group;
}

function removeNode(root: FilterGroupNode, id: string): FilterGroupNode {
  if (id === root.id) return root;
  return removeIn(root, id);
}

function toggleNegate(root: FilterGroupNode, id: string): FilterGroupNode {
  return updateTree(root, id, (n) => {
    if (n.negated) {
      const copy: FilterNode = { ...n };
      delete copy.negated;
      return copy;
    }
    return { ...n, negated: true };
  });
}

function setCombinator(root: FilterGroupNode, groupId: string, combinator: 'AND' | 'OR'): FilterGroupNode {
  return updateTree(root, groupId, (n) => (n.kind === 'group' && n.combinator !== combinator ? { ...n, combinator } : n));
}

function sortedParams(params: FilterParams | undefined): FilterParams {
  const out: FilterParams = {};
  if (!params) return out;
  const keys = Object.keys(params).sort();
  for (let i = 0; i < keys.length; i++) out[keys[i]] = params[keys[i]];
  return out;
}

function setRule(root: FilterGroupNode, ruleId: string, predicateKey: string, params: FilterParams): FilterGroupNode {
  return updateTree(root, ruleId, (n) => {
    if (n.kind !== 'rule') return n;
    if (n.predicateKey === predicateKey && JSON.stringify(sortedParams(n.params)) === JSON.stringify(sortedParams(params))) return n;
    const next: FilterRuleNode = { ...n, predicateKey };
    if (Object.keys(params).length > 0) next.params = sortedParams(params);
    else delete next.params;
    return next;
  });
}

function wrapInGroup(root: FilterGroupNode, id: string, groupId: string): FilterGroupNode {
  if (!canWrap(root, id)) return root;
  return updateTree(root, id, (n) => ({ id: groupId, kind: 'group', combinator: 'AND', children: [n] }));
}

function cloneWithIds(node: FilterNode, counter: { last: number }): FilterNode {
  counter.last++;
  const id = 'n' + counter.last;
  if (node.kind === 'rule') {
    const copy: FilterRuleNode = { ...node, id };
    if (node.params) copy.params = { ...node.params };
    return copy;
  }
  const children: FilterNode[] = [];
  for (let i = 0; i < node.children.length; i++) children.push(cloneWithIds(node.children[i], counter));
  return { ...node, id, children };
}

function duplicateIn(group: FilterGroupNode, id: string, counter: { last: number }): FilterGroupNode {
  let changed = false;
  const children: FilterNode[] = [];
  for (let i = 0; i < group.children.length; i++) {
    const child = group.children[i];
    if (child.id === id) {
      changed = true;
      children.push(child);
      children.push(cloneWithIds(child, counter));
    } else if (child.kind === 'group') {
      const inner = duplicateIn(child, id, counter);
      if (inner !== child) changed = true;
      children.push(inner);
    } else {
      children.push(child);
    }
  }
  return changed ? { ...group, children } : group;
}

function duplicateNode(root: FilterGroupNode, id: string): FilterGroupNode {
  if (id === root.id) return root;
  return duplicateIn(root, id, { last: largestNodeNumber(root) });
}

function canonicalTree(node: FilterNode): string {
  if (node.kind === 'rule') return JSON.stringify({ k: node.predicateKey, n: node.negated ? 1 : 0, p: sortedParams(node.params) });
  const parts: string[] = [];
  for (let i = 0; i < node.children.length; i++) parts.push(canonicalTree(node.children[i]));
  parts.sort();
  return JSON.stringify({ c: node.combinator, n: node.negated ? 1 : 0, x: parts });
}

function sameTree(a: FilterGroupNode | null, b: FilterGroupNode | null): boolean {
  if (a === null || b === null) return a === b;
  return canonicalTree(a) === canonicalTree(b);
}

function orderedNode(node: FilterNode): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  out.id = node.id;
  out.kind = node.kind;
  if (node.kind === 'rule') {
    out.predicateKey = node.predicateKey;
    if (node.negated) out.negated = true;
    if (node.params && Object.keys(node.params).length > 0) out.params = sortedParams(node.params);
    return out;
  }
  out.combinator = node.combinator;
  if (node.negated) out.negated = true;
  const children: Array<Record<string, unknown>> = [];
  for (let i = 0; i < node.children.length; i++) children.push(orderedNode(node.children[i]));
  out.children = children;
  return out;
}

function serializeTree(root: FilterGroupNode): string {
  return JSON.stringify({ version: FILTER_TREE_VERSION, root: orderedNode(root) });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

type TreeParseState = { count: number; ids: string[] };

function parseTreeNode(raw: unknown, depth: number, state: TreeParseState): FilterNode | null {
  if (!isPlainObject(raw)) return null;
  state.count++;
  if (state.count > MAX_TREE_NODES) return null;
  const id = raw.id;
  if (typeof id !== 'string' || id === '' || state.ids.indexOf(id) >= 0) return null;
  state.ids.push(id);
  const negatedRaw = raw.negated;
  if (negatedRaw !== undefined && typeof negatedRaw !== 'boolean') return null;
  if (raw.kind === 'rule') {
    const predicateKey = raw.predicateKey;
    if (typeof predicateKey !== 'string') return null;
    const rule: FilterRuleNode = { id, kind: 'rule', predicateKey };
    if (negatedRaw === true) rule.negated = true;
    const paramsRaw = raw.params;
    if (paramsRaw !== undefined) {
      if (!isPlainObject(paramsRaw)) return null;
      const params: FilterParams = {};
      const keys = Object.keys(paramsRaw).sort();
      for (let i = 0; i < keys.length; i++) {
        const value = paramsRaw[keys[i]];
        if (typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && isFinite(value))) params[keys[i]] = value;
        else return null;
      }
      if (keys.length > 0) rule.params = params;
    }
    return rule;
  }
  if (raw.kind === 'group') {
    if (depth > MAX_TREE_DEPTH) return null;
    const combinator = raw.combinator;
    if (combinator !== 'AND' && combinator !== 'OR') return null;
    const childrenRaw = raw.children;
    if (!Array.isArray(childrenRaw)) return null;
    const children: FilterNode[] = [];
    for (let i = 0; i < childrenRaw.length; i++) {
      const child = parseTreeNode(childrenRaw[i], depth + 1, state);
      if (!child) return null;
      children.push(child);
    }
    const group: FilterGroupNode = { id, kind: 'group', combinator, children };
    if (negatedRaw === true) group.negated = true;
    return group;
  }
  return null;
}

function parseTree(input: unknown): FilterGroupNode | null {
  let value: unknown = input;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch (e) {
      return null;
    }
  }
  if (!isPlainObject(value)) return null;
  let rootRaw: unknown = value;
  if (value.kind === undefined) {
    if (value.version !== FILTER_TREE_VERSION) return null;
    rootRaw = value.root;
  }
  const root = parseTreeNode(rootRaw, 1, { count: 0, ids: [] });
  return root && root.kind === 'group' ? root : null;
}

function encodeTreeText(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeTreeText(code: string): string | null {
  try {
    if (!/^[A-Za-z0-9_-]*$/.test(code)) return null;
    let b64 = code.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (e) {
    return null;
  }
}

function formulaPart(node: FilterNode, isRoot: boolean, labelOf: (rule: FilterRuleNode) => string): string {
  if (node.kind === 'rule') return (node.negated ? '!' : '') + labelOf(node);
  const parts: string[] = [];
  for (let i = 0; i < node.children.length; i++) {
    const part = formulaPart(node.children[i], false, labelOf);
    if (part !== '') parts.push(part);
  }
  if (parts.length === 0) return '';
  const inner = parts.join(node.combinator === 'AND' ? ' AND ' : ' OR ');
  if (node.negated) return '!(' + inner + ')';
  return parts.length >= 2 && !isRoot ? '(' + inner + ')' : inner;
}

function formulaText(root: FilterGroupNode, labelOf: (rule: FilterRuleNode) => string): string {
  return formulaPart(root, true, labelOf);
}

export { FILTER_TREE_VERSION, MAX_TREE_DEPTH, MAX_TREE_NODES, evaluateFilterTree, emptyTree, findNode, depthOf, heightOf, countRules, flattenRules, newNodeId, addRule, addGroup, removeNode, toggleNegate, setCombinator, setRule, wrapInGroup, duplicateNode, canAddGroup, canWrap, canonicalTree, sameTree, serializeTree, parseTree, encodeTreeText, decodeTreeText, formulaText };
export type { FilterParams, FilterRuleNode, FilterGroupNode, FilterNode, RuleState, RuleResult, PredicateDefinition, FilterRegistry, TreeResult };
