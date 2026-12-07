/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { SCOPE_401K, SCOPE_FIDELITY, SCOPE_PAY, fidelityScope, recordAction, type ActionEntry } from '../../shared/action-log';
import { auditRows, scopeName } from './action-audit';
import { LEAF_401K, LEAF_PAY, fidelityLeaf } from './scope-tree';
import { buildTree } from './scope-tree';

const e = (action: string, scope: string, at: number): ActionEntry => ({ page: 'p', action, scope, result: 'ok', details: '', at });

test('the scopes of the script are the leaf ids of the navbar tree', () => {
  expect(SCOPE_401K).toBe(LEAF_401K);
  expect(SCOPE_PAY).toBe(LEAF_PAY);
  expect(fidelityScope('X0001')).toBe(fidelityLeaf('X0001'));
});

test('the rows follow the ticked boxes, the newest first', () => {
  let log = recordAction({}, e('positions', SCOPE_FIDELITY, 1));
  log = recordAction(log, e('transactions', fidelityScope('X0001'), 2));
  log = recordAction(log, e('transactions', fidelityScope('X0002'), 3));
  log = recordAction(log, e('pay statements', SCOPE_PAY, 4));
  expect(auditRows(log, []).map((r) => r.at)).toEqual([4, 3, 2, 1]);
  expect(auditRows(log, [fidelityScope('X0001')]).map((r) => r.at)).toEqual([2, 1]);
  expect(auditRows(log, [SCOPE_PAY, SCOPE_401K]).map((r) => r.at)).toEqual([4]);
});

test('an account is named by the tree with the last 4 of its number, before the tree by the number alone', () => {
  const tree = buildTree({ fidelity: [{ number: 'X0001', name: 'Joint', group: 'Taxable' }], k401: true });
  expect(scopeName(fidelityScope('X0001'), tree)).toBe('Joint ···0001');
  expect(scopeName(fidelityScope('Z9999'), tree)).toBe('···9999');
  expect(scopeName(SCOPE_401K, null)).toBe('ADP 401k');
  expect(scopeName(SCOPE_FIDELITY, tree)).toBe('Fidelity');
});
