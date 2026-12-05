/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The scope tree: the plan's traces (owner 2026-12-03) and the rules of the strip. Names and numbers are made up
import { expect, test } from 'bun:test';
import { pageFacts, visiblePages } from './pages';
import { ADP, FIDELITY, LEAF_401K, LEAF_PAY, ROOT, buildTree, checkState, chipKids, chipLabel, fidelityLeaf, framedNodes, groupAccounts, groupId, leavesOf, leafNodes, migrateFolded, migrateScope, nodeOf, oldScopeIds, scopeWord, tickedOf, toggleFolded, treeWords, onlyNode, pathTo, scopeOf, scopeTitle, shownLeaves, toggleLeaf, toggleNode, validScope, type ScopeNode } from './scope-tree';

const acct = (number: string, name: string, group: string, type?: string) => ({ number, name, group, type });
// Fidelity = Investment {A1, A2}, Retirement {R1}; ADP = {K} (the plan's traces)
const FID = [acct('A1', 'Joint', 'Investment', 'Brokerage'), acct('A2', 'Kids', 'Investment', 'Brokerage'), acct('R1', 'Max ROTH IRA', 'Retirement', 'ROTH IRA')];
const tree = buildTree({ fidelity: FID, k401: true });
const [A1, A2, R1] = ['A1', 'A2', 'R1'].map(fidelityLeaf) as [string, string, string];
const K = LEAF_401K;
const INV = groupId(FIDELITY, 'Investment');
const RET = groupId(FIDELITY, 'Retirement');
const set = (...ids: string[]) => new Set(ids);
const sorted = (s: ReadonlySet<string>) => Array.from(s).sort();
const ALL = [A1, A2, R1, K];

test('the tree: All -> source -> group -> account; a source with nothing read is left out', () => {
  expect(tree.kids!.map((k) => k.id)).toEqual([FIDELITY, ADP]);
  expect(nodeOf(tree, FIDELITY)!.kids!.map((g) => [g.id, g.kids!.map((a) => a.id)])).toEqual([[INV, [A1, A2]], [RET, [R1]]]);
  expect(leavesOf(tree)).toEqual(ALL);
  expect(nodeOf(tree, R1)!.shelter).toBe('free');
  expect(nodeOf(tree, A1)!.shelter).toBeNull();
  expect(buildTree({ fidelity: [] , k401: true }).kids!.map((k) => k.id)).toEqual([ADP]);
  expect(buildTree({ fidelity: FID }).kids!.map((k) => k.id)).toEqual([FIDELITY]);
  expect(leavesOf(buildTree({ fidelity: [] }))).toEqual([]);
  expect(pathTo(tree, A2)!.map((n) => n.id)).toEqual([ROOT, FIDELITY, INV, A2]);
  expect(pathTo(tree, 'nope')).toBeNull();
  expect(groupAccounts([acct('1', 'a', 'G'), acct('2', 'b', 'H'), acct('3', 'c', 'G')]).map((g) => [g.name, g.accounts.map((a) => a.number)])).toEqual([['G', ['1', '3']], ['H', ['2']]]);
});

test('leaf ids of the 401k and the pay, in tree-only use', () => {
  const both = buildTree({ fidelity: FID, k401: true, pay: true });
  expect(nodeOf(both, ADP)!.kids!.map((k) => k.id)).toEqual(['adp:401k', 'adp:pay']);
  expect(LEAF_PAY).toBe('adp:pay');
  // the pages of only the pay: Taxes and Salary
  expect(visiblePages(pageFacts(shownLeaves(both, set(LEAF_PAY)).map((id) => ({ id, shelter: nodeOf(both, id)!.shelter }))))).toEqual(['taxes', 'salary']);
  // the ADP source: the 401k pages and the salary and taxes pages
  const adp = toggleNode(both, set(), ADP);
  expect(sorted(adp)).toEqual(['adp:401k', 'adp:pay']);
  expect(visiblePages(pageFacts(shownLeaves(both, adp).map((id) => ({ id, shelter: nodeOf(both, id)!.shelter }))))).toEqual(['summary', 'activity', 'taxes', 'salary']);
});

test('the five traces of the plan', () => {
  // All + tick Investment -> {A1, A2}
  expect(sorted(toggleNode(tree, set(...ALL), INV))).toEqual([A1, A2].sort());
  // Fidelity only + tick Investment -> {A1, A2}
  expect(sorted(toggleNode(tree, set(A1, A2, R1), INV))).toEqual([A1, A2].sort());
  // {A1, A2, K} + tick Retirement -> {A1, A2, R1, K}
  expect(sorted(toggleNode(tree, set(A1, A2, K), RET))).toEqual(ALL.slice().sort());
  // {A1, A2} + tick Investment -> none (= everything)
  expect(sorted(toggleNode(tree, set(A1, A2), INV))).toEqual([]);
  expect(shownLeaves(tree, set())).toEqual(ALL);
  // All + tick ADP -> {K}, then tick Fidelity -> All
  const adp = toggleNode(tree, set(...ALL), ADP);
  expect(sorted(adp)).toEqual([K]);
  const back = toggleNode(tree, adp, FIDELITY);
  expect(sorted(back)).toEqual(ALL.slice().sort());
  expect(sorted(framedNodes(tree, back))).toEqual([ROOT]);
});

test('the All checkbox: everything ticked -> nothing, else everything; an unknown node changes nothing', () => {
  expect(sorted(toggleNode(tree, set(...ALL), ROOT))).toEqual([]);
  expect(sorted(toggleNode(tree, set(A1), ROOT))).toEqual(ALL.slice().sort());
  expect(sorted(toggleNode(tree, set(), ROOT))).toEqual(ALL.slice().sort());
  expect(sorted(toggleNode(tree, set(A1, 'gone'), 'nope'))).toEqual([A1]);
});

test('an account checkbox adds or removes only it; a click on a chip shows only its leaves', () => {
  expect(sorted(toggleLeaf(tree, set(A1), K))).toEqual([A1, K].sort());
  expect(sorted(toggleLeaf(tree, set(A1, K), A1))).toEqual([K]);
  expect(sorted(toggleLeaf(tree, set(A1), 'fidelity:gone'))).toEqual([A1]);
  expect(sorted(onlyNode(tree, INV))).toEqual([A1, A2].sort());
  expect(sorted(onlyNode(tree, K))).toEqual([K]);
  expect(sorted(onlyNode(tree, 'nope'))).toEqual([]);
});

test('the frame: the highest node chosen whole whose parent is not', () => {
  expect(sorted(framedNodes(tree, set(...ALL)))).toEqual([ROOT]);
  expect(sorted(framedNodes(tree, set(A1, A2, R1)))).toEqual([FIDELITY]);
  expect(sorted(framedNodes(tree, set(A1, A2, K)))).toEqual([ADP, INV].sort());
  expect(sorted(framedNodes(tree, set(A1, R1)))).toEqual([A1, RET].sort());
  expect(sorted(framedNodes(tree, set()))).toEqual([]);
  expect(sorted(framedNodes(tree, set('gone')))).toEqual([]);
});

test('checkbox states: ticked, partly, clear', () => {
  expect(checkState(tree, set(...ALL))).toEqual({ checked: true, mixed: false });
  expect(checkState(tree, set(A1))).toEqual({ checked: false, mixed: true });
  expect(checkState(nodeOf(tree, INV)!, set(R1))).toEqual({ checked: false, mixed: false });
  expect(checkState(nodeOf(tree, K)!, set(K))).toEqual({ checked: true, mixed: false });
  expect(checkState(buildTree({ fidelity: [] }), set())).toEqual({ checked: false, mixed: false });
});

test('the title: All, one account, a whole source or group, up to three names, else a count', () => {
  const count = (n: number) => `${n} accounts`;
  expect(scopeTitle(tree, set(), count)).toBe('All accounts');
  expect(scopeTitle(tree, set(...ALL), count)).toBe('All accounts');
  expect(scopeTitle(tree, set(R1), count)).toBe('Max ROTH IRA');
  expect(scopeTitle(tree, set(A1, A2), count)).toBe('Investment');
  expect(scopeTitle(tree, set(A1, A2, R1), count)).toBe('Fidelity');
  expect(scopeTitle(tree, set(A1, R1), count)).toBe('Joint + Max ROTH IRA');
  expect(scopeTitle(tree, set(A1, A2, K), count)).toBe('Joint + Kids + ADP mykplan 401k');
  const five = buildTree({ fidelity: FID.concat(acct('A3', 'Three', 'Investment'), acct('A4', 'Four', 'Investment')), k401: true });
  expect(scopeTitle(five, set(fidelityLeaf('A3'), fidelityLeaf('A4'), A1, R1), count)).toBe('4 accounts');
});

test('a level with one child is one chip: the 401k alone in ADP is drawn as "ADP 401k"; with the pay, ADP -> 401k, Work', () => {
  const kids = (t: ScopeNode, id: string) => chipKids(t, nodeOf(t, id)!).map((k) => k.id);
  // All with Fidelity and ADP: the sources; ADP with the 401k alone is drawn as the 401k
  expect(kids(tree, ROOT)).toEqual([FIDELITY, K]);
  expect(chipLabel(tree, K)).toBe('ADP 401k');
  const both = buildTree({ fidelity: FID, k401: true, pay: true });
  expect(kids(both, ROOT)).toEqual([FIDELITY, ADP]);
  expect(kids(both, ADP)).toEqual([K, LEAF_PAY]);
  expect([chipLabel(both, K), chipLabel(both, LEAF_PAY), chipLabel(both, ADP)]).toEqual(['401k', 'Work', 'ADP']);
  // Fidelity alone (today's strip): All draws the groups itself, as today
  const fid = buildTree({ fidelity: FID });
  expect(kids(fid, ROOT)).toEqual([INV, RET]);
  expect(kids(fid, INV)).toEqual([A1, A2]);
  expect([chipLabel(fid, ROOT), chipLabel(fid, INV), chipLabel(fid, A1)]).toEqual(['All accounts', 'Investment', 'Joint']);
  expect(chipLabel(fid, 'nope')).toBe('nope');
});

test('a kept scope: only the leaves still there; the scope of before the tree as leaves', () => {
  expect(sorted(validScope(tree, set(A1, 'fidelity:closed')))).toEqual([A1]);
  expect(sorted(validScope(tree, set('fidelity:closed')))).toEqual([]);
  expect(scopeOf(tree, set(K, A2, A1))).toEqual([A1, A2, K]);
  expect(sorted(migrateScope(tree, 'all'))).toEqual(ALL.slice().sort());
  expect(sorted(migrateScope(tree, 'none'))).toEqual([]);
  expect(sorted(migrateScope(tree, 'group:Investment'))).toEqual([A1, A2].sort());
  expect(sorted(migrateScope(tree, 'group:Gone'))).toEqual([]);
  expect(sorted(migrateScope(tree, 'account:R1'))).toEqual([R1]);
  expect(sorted(migrateScope(tree, 'set:A2,R1,closed'))).toEqual([A2, R1].sort());
  expect(migrateFolded(['*', 'Retirement'])).toEqual([ROOT, RET]);
});

test('the kept scope: leaf ids, a node id standing for its leaves; unknown ids left out', () => {
  expect(Array.from(tickedOf(tree, [FIDELITY]))).toEqual([A1, A2, R1]);
  expect(Array.from(tickedOf(tree, [ADP, A1]))).toEqual([A1, K]);
  expect(Array.from(tickedOf(tree, [ROOT]))).toEqual(ALL);
  expect(Array.from(tickedOf(tree, ['fidelity:closed', 'group:fidelity/Gone']))).toEqual([]);
  expect(oldScopeIds('all')).toEqual([ROOT]);
  expect(oldScopeIds('none')).toEqual([]);
  expect(oldScopeIds('group:Investment')).toEqual([INV]);
  expect(oldScopeIds('set:A2,R1')).toEqual([A2, R1]);
  expect(leafNodes(tree, [R1, 'nope']).map((n) => [n.id, n.shelter])).toEqual([[R1, 'free']]);
});

test('the scope as an address word: all, one whole source, else none (never a number or a group name)', () => {
  expect([scopeWord(tree, []), scopeWord(tree, [ROOT]), scopeWord(tree, ALL)]).toEqual(['all', 'all', 'all']);
  expect([scopeWord(tree, [FIDELITY]), scopeWord(tree, [A1, A2, R1]), scopeWord(tree, [ADP]), scopeWord(tree, [K])]).toEqual(['fidelity', 'fidelity', 'adp', 'adp']);
  expect([scopeWord(tree, [INV]), scopeWord(tree, [A1, K])]).toEqual([null, null]);
  // a kept word says itself before the tree is read
  expect(scopeWord(buildTree({ fidelity: [] }), [FIDELITY])).toBe('fidelity');
});

test('a click on a chip folds it; the root folds everything or opens everything', () => {
  expect(toggleFolded([], INV)).toEqual([INV]);
  expect(toggleFolded([INV, RET], INV)).toEqual([RET]);
  expect(toggleFolded([], ROOT)).toEqual([ROOT]);
  expect(toggleFolded([ROOT], ROOT)).toEqual([]);
  expect(toggleFolded([RET, K], ROOT)).toEqual([]);
});

test('the strip\'s words: the short labels and the full names', () => {
  const w = treeWords();
  expect([w.all, w.allShort, w.k401, w.k401Short, w.payShort]).toEqual(['All accounts', 'All', 'ADP mykplan 401k', '401k', 'Work']);
  const t = buildTree({ fidelity: FID, k401: true }, w);
  expect([chipLabel(t, ROOT), chipLabel(t, K), nodeOf(t, K)!.name]).toEqual(['All', 'ADP 401k', 'ADP mykplan 401k']);
});

test('nothing here changes the tree or the set it is given', () => {
  const before = JSON.stringify(tree);
  const shown = set(A1, A2);
  toggleNode(tree, shown, INV); toggleNode(tree, shown, ROOT); toggleLeaf(tree, shown, K); framedNodes(tree, shown); onlyNode(tree, RET); migrateScope(tree, 'all');
  expect(JSON.stringify(tree)).toBe(before);
  expect(sorted(shown)).toEqual([A1, A2].sort());
});
