/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { earlierKey, migrateStorage, migrateValues, renamedKey } from './rename';

const box = (init: Record<string, string>) => {
  const m = new Map(Object.entries(init));
  return { m, get length() { return m.size; }, key: (i: number) => Array.from(m.keys())[i] ?? null, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } };
};

test('a key of the earlier name gets the new one, others stay', () => {
  expect(renamedKey('fidelity-accounts.prefs')).toBe('accounts.prefs');
  expect(renamedKey('fidelity-accounts-theme')).toBe('accounts-theme');
  expect(renamedKey('fidelity-accounts')).toBe('accounts');
  expect(renamedKey('twitter.prefs')).toBe('twitter.prefs');
  expect(renamedKey('my-fidelity-accounts')).toBe('my-fidelity-accounts');
  expect(earlierKey('accounts.login')).toBe('fidelity-accounts.login');
  expect(earlierKey('other.key')).toBeNull();
});

test('localStorage of the earlier name is moved once; a newer value wins; other apps are not touched', () => {
  const s = box({ 'fidelity-accounts.prefs': 'old-prefs', 'fidelity-accounts-theme': 'dark', 'fidelity-accounts.lang': 'ru', 'accounts.lang': 'en', 'twitter.prefs': 'x' });
  expect(migrateStorage(s)).toBe(2);
  expect(Object.fromEntries(s.m)).toEqual({ 'accounts.lang': 'en', 'twitter.prefs': 'x', 'accounts.prefs': 'old-prefs', 'accounts-theme': 'dark' });
  expect(migrateStorage(s)).toBe(0);
});

test('named values of a key store are moved the same way', () => {
  const m = new Map<string, unknown>([['fidelity-accounts.dataset', '{"a":1}'], ['fidelity-accounts.watch', false], ['fidelity-accounts.pin', { id: 'new' }], ['accounts.pin', { id: 'kept' }]]);
  const store = { get: (k: string) => m.get(k), set: (k: string, v: unknown) => { m.set(k, v); }, remove: (k: string) => { m.delete(k); } };
  expect(migrateValues(['accounts.dataset', 'accounts.watch', 'accounts.pin', 'accounts.never'], store)).toBe(2);
  // false is a value too; the value kept under the new name wins
  expect(Object.fromEntries(m)).toEqual({ 'accounts.pin': { id: 'kept' }, 'accounts.dataset': '{"a":1}', 'accounts.watch': false });
});
