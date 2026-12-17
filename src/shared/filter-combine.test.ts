/// <reference types="bun" />
/// <reference lib="esnext" />
// combineScreens (owner 2026-12-16: several screens in one run): AND and OR of two and three trees, one tree unchanged, the
// third state kept inside a combined tree, unique ids
import { describe, expect, test } from 'bun:test';
import { canJoin, combineScreens } from './filter-combine';
import { evaluateFilterTree, flattenRules, parseTree, type FilterGroupNode, type FilterNode, type FilterParams, type FilterRegistry } from './filter-tree';

type Item = { a: number | null; b: number | null };
const registry: FilterRegistry<Item> = {
  gt: { key: 'gt', label: 'Greater', supported: true, evaluate: (item: Item, p: FilterParams) => {
    const v = item[p.f === 'a' ? 'a' : 'b'];
    if (v === null) return { state: 'missing', missing: [String(p.f)] };
    return { state: v > Number(p.min) ? 'match' : 'fail' };
  } },
};
const R = (id: string, f: string, min: number, negated = false): FilterNode => ({ id, kind: 'rule', predicateKey: 'gt', params: { f, min }, ...(negated ? { negated: true } : {}) });
const G = (children: FilterNode[], combinator: 'AND' | 'OR' = 'AND'): FilterGroupNode => ({ id: 'n0', kind: 'group', combinator, children });
const A = G([R('n1', 'a', 5)]);
const B = G([R('n1', 'b', 5)]);
const C = G([R('n1', 'a', 100), R('n2', 'b', 100)], 'OR');
const hit = (t: FilterGroupNode, a: number | null, b: number | null) => evaluateFilterTree(t, { a, b }, registry);

describe('combineScreens', () => {
  test('AND of two: both must match', () => {
    const t = combineScreens('AND', [A, B]);
    expect(t.combinator).toBe('AND');
    expect([hit(t, 9, 9).matched, hit(t, 9, 1).matched, hit(t, 1, 9).matched, hit(t, 1, 1).matched]).toEqual([true, false, false, false]);
  });
  test('OR of two: one is enough', () => {
    const t = combineScreens('OR', [A, B]);
    expect([hit(t, 9, 9).matched, hit(t, 9, 1).matched, hit(t, 1, 9).matched, hit(t, 1, 1).matched]).toEqual([true, true, true, false]);
  });
  test('three screens', () => {
    expect(combineScreens('OR', [A, B, C]).children.length).toBe(3);
    expect(hit(combineScreens('AND', [A, B, C]), 200, 200).matched).toBe(true);
    expect(hit(combineScreens('AND', [A, B, C]), 9, 9).matched).toBe(false);
    expect(hit(combineScreens('OR', [A, B, C]), 1, 1).matched).toBe(false);
  });
  test('one screen comes back unchanged', () => {
    expect(combineScreens('AND', [A])).toBe(A);
    expect(combineScreens('OR', [C])).toBe(C);
  });
  test('missing data stays the third state inside a combined tree: neither the rule nor its ! matches', () => {
    const plain = combineScreens('AND', [A, B]);
    const neg = combineScreens('AND', [G([R('n1', 'a', 5, true)]), B]);
    expect(hit(plain, null, 9).state).toBe('missing');
    expect(hit(neg, null, 9).state).toBe('missing');
    expect(hit(neg, null, 9).matched).toBe(false);
    expect(hit(combineScreens('OR', [A, B]), null, 9).matched).toBe(true);
  });
  test('ids are unique and the result survives a save and load', () => {
    const t = combineScreens('AND', [A, B, C]);
    const ids = [t.id, ...t.children.map((c) => c.id), ...flattenRules(t).map((r) => r.id)];
    expect(new Set(ids).size).toBe(ids.length);
    expect(parseTree(JSON.stringify(t))).not.toBeNull();
  });
  test('canJoin: a screen two groups deep fits under the new root, three deep does not', () => {
    expect(canJoin(A)).toBe(true);
    expect(canJoin(G([G([R('n2', 'a', 1)])]))).toBe(true);
    expect(canJoin(G([G([G([R('n3', 'a', 1)])])]))).toBe(false);
  });
});
