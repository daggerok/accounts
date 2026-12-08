/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { ADP_LEAD_FRESH_MS } from './adp-sync';
import { ASK_FRESH_MS, addAsk, askOf, tabLead, type LeadStore } from './fidelity-lead';

const KEY = 'accounts.fidelityLead';
const shared = (): LeadStore & { map: Map<string, unknown> } => {
  const map = new Map<string, unknown>();
  return { map, get: (k) => (map.has(k) ? map.get(k) : null), set: (k, v) => { map.set(k, JSON.parse(JSON.stringify(v))); }, del: (k) => { map.delete(k); } };
};

test('two Fidelity tabs: the first one leads, the second waits until the first goes', () => {
  const store = shared();
  let now = 1_000_000;
  const a = tabLead(store, KEY, 'tab-a', () => now);
  const b = tabLead(store, KEY, 'tab-b', () => now);
  expect(a.claim()).toBe(true);
  expect(b.claim()).toBe(false);
  // the 30 s beat keeps the lead with the first tab
  now += 30_000;
  expect(a.claim()).toBe(true);
  expect(b.claim()).toBe(false);
  expect([a.leads(), b.leads()]).toEqual([true, false]);
  // a waiting tab giving up changes nothing
  b.release();
  expect(a.leads()).toBe(true);
  // the lead tab goes: the other takes over at its next beat
  a.release();
  expect(b.claim()).toBe(true);
  expect(a.leads()).toBe(false);
});

test('a lead tab that stopped beating (crashed, frozen) is taken over once its lead is stale', () => {
  const store = shared();
  let now = 1_000_000;
  const a = tabLead(store, KEY, 'tab-a', () => now);
  const b = tabLead(store, KEY, 'tab-b', () => now);
  a.claim();
  now += ADP_LEAD_FRESH_MS - 1;
  expect(b.claim()).toBe(false);
  now += 1;
  expect(b.claim()).toBe(true);
  expect(a.leads()).toBe(false);
});

test('a waiting tab asks the lead to write its sets and run the due reads; asks add up', () => {
  const now = 2_000_000;
  const first = addAsk(null, { sets: ['summary', 'positions'] }, now);
  expect(first).toEqual({ at: now, sets: ['summary', 'positions'], due: false, asked: false });
  const second = addAsk(first, { sets: ['positions', 'transactions'], due: true, asked: true }, now + 5);
  expect(second).toEqual({ at: now + 5, sets: ['summary', 'positions', 'transactions'], due: true, asked: true });
  // asked stays asked when a later quiet ask comes on top
  expect(addAsk(second, { due: true }, now + 9)).toMatchObject({ due: true, asked: true });
  expect(askOf(second, now + 10)).toEqual(second);
});

test('a stale, future or malformed ask reads as none; unknown sets are dropped', () => {
  const now = 3_000_000;
  expect(askOf({ at: now - ASK_FRESH_MS - 1, sets: ['summary'], due: true, asked: false }, now)).toBeNull();
  expect(askOf({ at: now + 3_600_000, sets: ['summary'] }, now)).toBeNull();
  expect(askOf({ sets: ['summary'] }, now)).toBeNull();
  expect(askOf('x', now)).toBeNull();
  expect(askOf({ at: now, sets: ['summary', 'nope'] }, now)).toEqual({ at: now, sets: ['summary'], due: false, asked: false });
  // a stale ask is not carried into a new one
  expect(addAsk({ at: now - ASK_FRESH_MS - 1, sets: ['betas'], due: true, asked: true }, { sets: ['summary'] }, now)).toEqual({ at: now, sets: ['summary'], due: false, asked: false });
});
