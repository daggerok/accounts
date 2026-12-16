/// <reference types="bun" />
/// <reference lib="esnext" />
// The rules of filter-tree.ts (pattern filter-tree): evaluation with three states, mutators, JSON, share code, formula text.
// The same cases as the workspace block's test (.claude/tools/etfs/ui-std/filter-tree.test.ts), typed, on the copy here
import { describe, expect, test } from 'bun:test';
import * as T from './filter-tree';
import type { FilterGroupNode, FilterNode, FilterParams, FilterRegistry, FilterRuleNode } from './filter-tree';

type Item = { a: number | null; b: number | null };

function registry(): FilterRegistry<Item> {
  return {
    gt: {
      key: 'gt',
      label: 'Greater',
      supported: true,
      evaluate: (item: Item, params: FilterParams) => {
        const v = item[params.f === 'a' ? 'a' : 'b'];
        if (v === null) return { state: 'missing', missing: [String(params.f)] };
        return { state: v > Number(params.min) ? 'match' : 'fail' };
      },
    },
    later: { key: 'later', label: 'Later', supported: false, reason: 'no data yet', evaluate: () => ({ state: 'match' }) },
    quiet: { key: 'quiet', label: 'Quiet', supported: true, evaluate: () => ({ state: 'skip' }) },
  };
}

function R(id: string, f: string, min: number, negated = false): FilterRuleNode {
  const rule: FilterRuleNode = { id, kind: 'rule', predicateKey: 'gt', params: { f, min } };
  if (negated) rule.negated = true;
  return rule;
}
function G(id: string, combinator: 'AND' | 'OR', children: FilterNode[], negated = false): FilterGroupNode {
  const g: FilterGroupNode = { id, kind: 'group', combinator, children };
  if (negated) g.negated = true;
  return g;
}
function run(root: FilterGroupNode, a: number | null, b: number | null) {
  return T.evaluateFilterTree(root, { a, b }, registry());
}
const group = (n: FilterNode | undefined): FilterGroupNode => {
  if (!n || n.kind !== 'group') throw new Error('not a group');
  return n;
};
const rule = (n: FilterNode | undefined): FilterRuleNode => {
  if (!n || n.kind !== 'rule') throw new Error('not a rule');
  return n;
};

describe('evaluation', () => {
  test('1 empty root matches', () => {
    const r = run(G('n0', 'AND', []), 1, 1);
    expect(r.state).toBe('match');
    expect(r.matched).toBe(true);
    expect([r.matchedRuleIds, r.failedRuleIds, r.missingDataRuleIds]).toEqual([[], [], []]);
  });

  test('2 AND all match', () => {
    const r = run(G('n0', 'AND', [R('r1', 'a', 1), R('r2', 'b', 1)]), 2, 3);
    expect(r.state).toBe('match');
    expect(r.matchedRuleIds).toEqual(['r1', 'r2']);
  });

  test('3 AND stops at the first fail', () => {
    const r = run(G('n0', 'AND', [R('r1', 'a', 1), R('r2', 'b', 1)]), 0, 3);
    expect(r.state).toBe('fail');
    expect(r.failedRuleIds).toEqual(['r1']);
    expect(r.matchedRuleIds).toEqual([]);
  });

  test('4 OR stops at the first match', () => {
    const r = run(G('n0', 'OR', [R('r1', 'a', 1), R('r2', 'b', 1)]), 2, null);
    expect(r.state).toBe('match');
    expect(r.matchedRuleIds).toEqual(['r1']);
    expect(r.missingDataRuleIds).toEqual([]);
  });

  test('5 AND: a fail beats missing', () => {
    const r = run(G('n0', 'AND', [R('r1', 'a', 1), R('r2', 'b', 1)]), null, 0);
    expect(r.state).toBe('fail');
    expect(r.missingDataRuleIds).toEqual(['r1']);
    expect(r.failedRuleIds).toEqual(['r2']);
  });

  test('6 AND: missing and match is missing', () => {
    const r = run(G('n0', 'AND', [R('r1', 'a', 1), R('r2', 'b', 1)]), null, 5);
    expect(r.state).toBe('missing');
    expect(r.matched).toBe(false);
    expect(r.missingDataRuleIds).toEqual(['r1']);
    expect(r.matchedRuleIds).toEqual(['r2']);
    expect(r.missing).toEqual(['a']);
  });

  test('7 negated rule', () => {
    const root = G('n0', 'AND', [R('r1', 'a', 1, true)]);
    expect(run(root, 0, 0).state).toBe('match');
    expect(run(root, 2, 0).state).toBe('fail');
    expect(run(root, null, 0).state).toBe('missing');
  });

  test('8 negated root', () => {
    const root = G('n0', 'AND', [R('r1', 'a', 1), R('r2', 'b', 1)], true);
    expect(run(root, 2, 0).state).toBe('match');
    expect(run(root, 2, 3).state).toBe('fail');
    expect(run(root, 2, null).state).toBe('missing');
  });

  test('9 an empty sub-group is left out, negated or not', () => {
    for (const negated of [false, true]) {
      const root = G('n0', 'AND', [R('r1', 'a', 1), G('g', 'OR', [], negated)]);
      expect(run(root, 2, 0).state).toBe('match');
      expect(run(root, 0, 0).state).toBe('fail');
    }
  });

  test('10 OR with an empty group first', () => {
    const root = G('n0', 'OR', [G('g', 'AND', []), R('r1', 'a', 1)]);
    expect(run(root, 0, 0).state).toBe('fail');
  });

  test('11 unsupported and unknown rules are missing', () => {
    const later = G('n0', 'AND', [{ id: 'r1', kind: 'rule', predicateKey: 'later' }]);
    const nope = G('n0', 'AND', [{ id: 'r1', kind: 'rule', predicateKey: 'nope' }]);
    expect(run(later, 1, 1).missing).toEqual(['no data yet']);
    expect(run(later, 1, 1).state).toBe('missing');
    expect(run(nope, 1, 1).missing).toEqual(['unknown rule: nope']);
  });

  test('12 skip rules are left out', () => {
    const quiet: FilterRuleNode = { id: 'q', kind: 'rule', predicateKey: 'quiet' };
    expect(run(G('n0', 'AND', [quiet, R('r1', 'a', 1)]), 2, 0).state).toBe('match');
    expect(run(G('n0', 'AND', [quiet]), 2, 0).state).toBe('match');
  });

  test('13 OR: missing, then a match', () => {
    const root = G('n0', 'OR', [R('r1', 'a', 1), R('r2', 'b', 1)]);
    expect(run(root, null, 0).state).toBe('missing');
    expect(run(root, null, 2).state).toBe('match');
  });
});

describe('mutators', () => {
  test('addRule into a sub-group never changes the input', () => {
    const root = G('n0', 'AND', [G('n1', 'OR', [R('r1', 'a', 1)])]);
    const before = JSON.parse(JSON.stringify(root));
    const next = T.addRule(root, 'n1', R('r2', 'b', 2));
    expect(root).toEqual(before);
    expect(next).not.toBe(root);
    expect(T.flattenRules(next).map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(T.addRule(root, 'nope', R('r3', 'a', 1))).toBe(root);
  });

  test('three nested groups: no more groups', () => {
    let root = T.emptyTree('n0');
    root = T.addGroup(root, 'n0', G('n1', 'AND', []));
    root = T.addGroup(root, 'n1', G('n2', 'AND', []));
    expect(T.depthOf(root, 'n2')).toBe(3);
    expect(T.canAddGroup(root, 'n2')).toBe(false);
    expect(T.addGroup(root, 'n2', G('n3', 'AND', []))).toBe(root);
    expect(T.canAddGroup(root, 'n1')).toBe(true);
  });

  test('removeNode of the root and of an unknown id is the same object', () => {
    const root = G('n0', 'AND', [R('r1', 'a', 1)]);
    expect(T.removeNode(root, 'n0')).toBe(root);
    expect(T.removeNode(root, 'zzz')).toBe(root);
    expect(T.removeNode(root, 'r1').children).toEqual([]);
  });

  test('wrapInGroup', () => {
    const root = G('n0', 'AND', [R('r1', 'a', 1), R('r2', 'b', 1)]);
    const next = T.wrapInGroup(root, 'r1', 'g1');
    expect(next).toEqual(G('n0', 'AND', [G('g1', 'AND', [R('r1', 'a', 1)]), R('r2', 'b', 1)]));
    expect(T.wrapInGroup(root, 'n0', 'g1')).toBe(root);
  });

  test('duplicateNode counts the new ids up', () => {
    const root = G('n0', 'AND', [G('n1', 'OR', [R('n2', 'a', 1), R('n3', 'b', 1)]), R('n7', 'a', 2)]);
    const next = T.duplicateNode(root, 'n1');
    expect(next.children.length).toBe(3);
    expect(next.children[0]!.id).toBe('n1');
    const copy = group(next.children[1]);
    expect([copy.id, copy.children[0]!.id, copy.children[1]!.id]).toEqual(['n8', 'n9', 'n10']);
    expect(T.duplicateNode(root, 'n0')).toBe(root);
  });

  test('toggleNegate twice leaves no negated key', () => {
    const root = G('n0', 'AND', [R('r1', 'a', 1)]);
    const once = T.toggleNegate(root, 'r1');
    expect(once.children[0]!.negated).toBe(true);
    const twice = T.toggleNegate(once, 'r1');
    expect('negated' in twice.children[0]!).toBe(false);
    expect(T.toggleNegate(root, 'zzz')).toBe(root);
  });

  test('setCombinator and setRule keep the object when nothing changes', () => {
    const root = G('n0', 'AND', [R('r1', 'a', 1)]);
    expect(T.setCombinator(root, 'n0', 'AND')).toBe(root);
    expect(T.setCombinator(root, 'n0', 'OR').combinator).toBe('OR');
    expect(T.setRule(root, 'r1', 'gt', { min: 1, f: 'a' })).toBe(root);
    expect(rule(T.setRule(root, 'r1', 'gt', { f: 'b', min: 5 }).children[0]).params).toEqual({ f: 'b', min: 5 });
  });

  test('newNodeId', () => {
    expect(T.newNodeId(G('n0', 'AND', [R('n3', 'a', 1), R('x', 'a', 1)]))).toBe('n4');
    expect(T.newNodeId(G('root', 'AND', []))).toBe('n1');
  });

  test('canWrap respects the depth limit', () => {
    const root = G('n0', 'AND', [G('n1', 'AND', [G('n2', 'AND', [R('r1', 'a', 1)])]), R('r2', 'a', 1)]);
    expect(T.canWrap(root, 'r1')).toBe(false);
    expect(T.canWrap(root, 'r2')).toBe(true);
    expect(T.canWrap(root, 'n0')).toBe(false);
  });

  test('canWrap of a group counts its own height', () => {
    const deep = G('n0', 'AND', [G('g1', 'AND', [G('g2', 'AND', [R('r1', 'a', 1)])])]);
    expect(T.canWrap(deep, 'g2')).toBe(false);
    expect(T.wrapInGroup(deep, 'g2', 'x')).toBe(deep);
    expect(T.canWrap(deep, 'g1')).toBe(false);
    const flat = G('n0', 'AND', [G('g1', 'AND', [R('r1', 'a', 1)])]);
    expect(T.canWrap(flat, 'g1')).toBe(true);
    const wrapped = T.wrapInGroup(flat, 'g1', 'x');
    expect(wrapped).not.toBe(flat);
    expect(T.parseTree(T.serializeTree(wrapped))).not.toBeNull();
  });
});

describe('text', () => {
  const SAMPLE = G('n0', 'AND', [
    { id: 'n1', kind: 'rule', predicateKey: 'column', params: { expr: '>0', col: 'dividendAmount' } },
    G('n2', 'OR', [], true),
  ]);
  const SERIALIZED =
    '{"version":1,"root":{"id":"n0","kind":"group","combinator":"AND","children":[{"id":"n1","kind":"rule","predicateKey":"column","params":{"col":"dividendAmount","expr":">0"}},{"id":"n2","kind":"group","combinator":"OR","negated":true,"children":[]}]}}';

  test('serializeTree is exact and parseTree reads it back', () => {
    expect(T.serializeTree(SAMPLE)).toBe(SERIALIZED);
    expect(T.parseTree(SERIALIZED)).toEqual(SAMPLE);
    expect(T.parseTree(JSON.parse(SERIALIZED))).toEqual(SAMPLE);
    expect(T.parseTree(JSON.stringify(SAMPLE))).toEqual(SAMPLE);
  });

  test('parseTree refuses bad input', () => {
    expect(T.parseTree(SERIALIZED.replace('"version":1', '"version":2'))).toBeNull();
    const deep = G('n0', 'AND', [G('n1', 'AND', [G('n2', 'AND', [G('n3', 'AND', [])])])]);
    expect(T.parseTree(deep)).toBeNull();
    expect(T.parseTree(G('n0', 'AND', [R('n1', 'a', 1), R('n1', 'b', 1)]))).toBeNull();
    expect(T.parseTree(R('n1', 'a', 1))).toBeNull();
    expect(T.parseTree({ id: 'n0', kind: 'group', combinator: 'AND', children: [{ id: 'n1', kind: 'rule', predicateKey: 'gt', params: { f: null } }] })).toBeNull();
    const many: FilterNode[] = [];
    for (let i = 1; i <= 201; i++) many.push(R('r' + i, 'a', 1));
    expect(T.parseTree(G('n0', 'AND', many))).toBeNull();
    expect(T.parseTree('not json')).toBeNull();
  });

  test('share code round trip', () => {
    const text = '{"имя":"Дивиденд +/="}';
    const code = T.encodeTreeText(text);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(T.decodeTreeText(code)).toBe(text);
    expect(T.decodeTreeText('*')).toBeNull();
  });

  test('canonicalTree ignores ids and order', () => {
    const A = R('x', 'a', 1);
    const B = R('y', 'b', 2);
    const one = G('n0', 'AND', [A, B]);
    const two = G('m0', 'AND', [R('p', 'b', 2), R('q', 'a', 1)]);
    expect(T.canonicalTree(one)).toBe(T.canonicalTree(two));
    expect(T.sameTree(one, two)).toBe(true);
    expect(T.sameTree(G('n0', 'OR', [A, B]), one)).toBe(false);
    expect(T.sameTree(G('n0', 'AND', [R('x', 'a', 1, true), B]), one)).toBe(false);
    expect(T.sameTree(null, null)).toBe(true);
    expect(T.sameTree(one, null)).toBe(false);
  });

  const labels: Record<string, string> = { drips: 'DRIPs', trap: 'Dividends Trap', dg: 'Dividend Growth >= 25y', sc: 'Steady Consolidation' };
  const labelOf = (r: FilterRuleNode): string => labels[r.predicateKey] ?? r.predicateKey;
  const K = (id: string, key: string, negated = false): FilterRuleNode => {
    const r: FilterRuleNode = { id, kind: 'rule', predicateKey: key };
    if (negated) r.negated = true;
    return r;
  };

  test('formulaText', () => {
    const root = G('n0', 'AND', [G('n1', 'AND', [K('a', 'drips'), K('b', 'trap', true)]), G('n2', 'OR', [K('c', 'dg'), K('d', 'sc')])]);
    expect(T.formulaText(root, labelOf)).toBe('(DRIPs AND !Dividends Trap) AND (Dividend Growth >= 25y OR Steady Consolidation)');
    expect(T.formulaText(G('n0', 'AND', [G('n1', 'OR', [K('a', 'drips')])]), labelOf)).toBe('DRIPs');
    expect(T.formulaText(G('n0', 'AND', [K('a', 'drips'), K('b', 'sc')], true), labelOf)).toBe('!(DRIPs AND Steady Consolidation)');
    expect(T.formulaText(G('n0', 'AND', []), labelOf)).toBe('');
  });
});
