/// <reference types="bun" />
/// <reference lib="esnext" />
import { beforeEach, describe, expect, test } from 'bun:test';
import { SheetsClient, setRetrySleep } from '../../shared/sheets/client';
import { fakeSheets, sheetState } from '../../shared/sheets/fake-sheets';
import { SCREENS_TAB } from '../../shared/screens-tab';
import { NO_TRAP_DEF, treeOfFilters, type OwnScreen } from './screens';
import { SCREENS_SYNCED_KEY, autoScreens, ownOf, resetScreensSync, rowOf, syncScreens } from './screens-sync';

const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m }; };
const setup = () => {
  const fake = fakeSheets();
  const client = new SheetsClient({ fetch: fake.fetch, getToken: async () => 't', spreadsheetId: 'book' });
  return { fake, client, store: memory() };
};
const own = (id: string, name: string, extra: Partial<OwnScreen['def']> = {}): OwnScreen => ({ id, name, def: { tree: treeOfFilters({ dividendAmount: '>0' }), sort: { key: 'dripUsd', dir: 1 }, show: ['drip', 'dripUsd'], ...extra } });

beforeEach(() => resetScreensSync());

describe('rowOf and ownOf', () => {
  test('a screen goes to a row and back the same', () => {
    const o = own('own-1', 'Demo');
    expect(rowOf(o)).toEqual({ id: 'own-1', name: 'Demo', rules: { tree: treeOfFilters({ dividendAmount: '>0' }), sort: { key: 'dripUsd', dir: 1 } }, show: 'drip,dripUsd' });
    expect(ownOf(rowOf(o))).toEqual(o);
    // a tree with a negated group goes there and back the same
    const trap = { id: 'own-2', name: 'Demo 2', def: NO_TRAP_DEF };
    expect(ownOf(rowOf(trap))).toEqual(trap);
  });
  test('a row written before the trees (filters by column) reads as a screen with one column rule', () => {
    const o = ownOf({ id: 'own-1', name: 'A', rules: { filters: { beta: '>1' }, sort: null }, show: 'beta' });
    expect(o).toEqual({ id: 'own-1', name: 'A', def: { tree: treeOfFilters({ beta: '>1' }), sort: null, show: ['beta'] } });
    expect(o!.def.tree.children.length).toBe(1);
  });
  test('an empty filter row is not written', () => {
    expect(rowOf(own('own-1', 'Demo', { tree: treeOfFilters({ a: '', b: '>1' }) })).rules).toEqual({ tree: { id: 'n0', kind: 'group', combinator: 'AND', children: [treeOfFilters({ a: '', b: '>1' }).children[1]] }, sort: { key: 'dripUsd', dir: 1 } });
  });
  test('a broken row reads as nothing', () => {
    expect(ownOf({ id: 'own-1', name: 'Demo', rules: {} })).toBeNull();
    expect(ownOf({ id: 'x', name: 'Demo', rules: { filters: {}, sort: { key: 'a', dir: 1 } } })).toBeNull();
  });
});

describe('syncScreens', () => {
  test('first run writes the tab: header and one row a screen, in few requests', async () => {
    const { fake, client, store } = setup();
    const r = await syncScreens(client, [own('own-1', 'Demo'), own('own-2', 'Demo 2')], store);
    expect(r).toEqual({ kind: 'done', added: 2, updated: 0, removed: 0 });
    const state = sheetState(fake.tabs)['fidelity_screens']!;
    expect(state[0]).toEqual(SCREENS_TAB.columns);
    expect(state.slice(1).map((row) => [row[0], row[1], row[3]])).toEqual([['own-1', 'Demo', 'drip,dripUsd'], ['own-2', 'Demo 2', 'drip,dripUsd']]);
    expect(JSON.parse(String(state[1]![2]))).toEqual({ tree: treeOfFilters({ dividendAmount: '>0' }), sort: { key: 'dripUsd', dir: 1 } });
    expect(store.m.get(SCREENS_SYNCED_KEY)).toBe('book');
  });
  test('a rename updates the row in place, a delete blanks it, nothing else is touched', async () => {
    const { fake, client, store } = setup();
    await syncScreens(client, [own('own-1', 'Demo'), own('own-2', 'Demo 2')], store);
    expect(await syncScreens(client, [own('own-1', 'Renamed')], store)).toEqual({ kind: 'done', added: 0, updated: 1, removed: 1 });
    const state = sheetState(fake.tabs)['fidelity_screens']!;
    expect(state[1]![1]).toBe('Renamed');
    expect((state[2] ?? []).every((c) => c === '')).toBe(true);
  });
  test('the same list again writes nothing', async () => {
    const { fake, client, store } = setup();
    await syncScreens(client, [own('own-1', 'Demo')], store);
    const before = fake.calls.filter((c) => c.method !== 'GET').length;
    expect(await syncScreens(client, [own('own-1', 'Demo')], store)).toEqual({ kind: 'done', added: 0, updated: 0, removed: 0 });
    expect(fake.calls.filter((c) => c.method !== 'GET').length).toBe(before);
  });
  test('a browser that never synced this sheet and has no screens takes them from it', async () => {
    const a = setup();
    await syncScreens(a.client, [own('own-1', 'Demo')], a.store);
    const fresh = memory();
    const r = await syncScreens(a.client, [], fresh);
    expect(r).toEqual({ kind: 'loaded', own: [own('own-1', 'Demo')] });
    expect(fresh.m.get(SCREENS_SYNCED_KEY)).toBe('book');
  });
  test('a browser that synced this sheet and deleted every screen empties the tab, never reloads them', async () => {
    const { fake, client, store } = setup();
    await syncScreens(client, [own('own-1', 'Demo')], store);
    expect(await syncScreens(client, [], store)).toEqual({ kind: 'done', added: 0, updated: 0, removed: 1 });
    expect((sheetState(fake.tabs)['fidelity_screens']![1] ?? []).every((c) => c === '')).toBe(true);
  });
  test('a failure is reported, not thrown', async () => {
    const { store } = setup();
    setRetrySleep(async () => {});
    try {
      const bad = new SheetsClient({ fetch: async () => new Response('{}', { status: 500 }), getToken: async () => 't', spreadsheetId: 'book' });
      const r = await syncScreens(bad, [own('own-1', 'Demo')], store);
      expect(r.kind).toBe('failed');
    } finally { setRetrySleep(); }
  });
});

describe('autoScreens', () => {
  test('writes the current list, loads a sheet list into an empty browser, skips an unchanged list', async () => {
    const { fake, client, store } = setup();
    let list: OwnScreen[] = [own('own-1', 'Demo')];
    const seen: string[] = [];
    await autoScreens(() => client, () => list, (o) => { list = o; }, (r) => seen.push(r.kind), store);
    expect(seen).toEqual(['done']);
    const calls = fake.calls.length;
    await autoScreens(() => client, () => list, (o) => { list = o; }, (r) => seen.push(r.kind), store);
    expect(seen).toEqual(['done']);
    expect(fake.calls.length).toBe(calls);
    const fresh = memory();
    let other: OwnScreen[] = [];
    await autoScreens(() => client, () => other, (o) => { other = o; }, (r) => seen.push(r.kind), fresh);
    expect(seen).toEqual(['done', 'loaded']);
    expect(other).toEqual([own('own-1', 'Demo')]);
  });
});
