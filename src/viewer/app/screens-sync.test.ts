/// <reference types="bun" />
/// <reference lib="esnext" />
import { beforeEach, describe, expect, test } from 'bun:test';
import { SheetsClient, setRetrySleep } from '../../shared/sheets/client';
import { fakeSheets, sheetState } from '../../shared/sheets/fake-sheets';
import { SCREENS_TAB } from '../../shared/screens-tab';
import { NO_TRAP_DEF, treeOfFilters, type OwnScreen } from './screens';
import { SCREENS_SYNCED_KEY, ownPatch } from './screens';
import { knownOf, ownOf, rowOf } from './screens-merge';
import { autoScreens, resetScreensSync, syncScreens } from './screens-sync';
import { KEY, adoptStoredScreens, forgetLostScreens, prefs, resetView, setPrefs } from './prefs';
import { applySettings } from './transfer';

const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, m }; };
const setup = () => {
  const fake = fakeSheets();
  const client = new SheetsClient({ fetch: fake.fetch, getToken: async () => 't', spreadsheetId: 'book' });
  return { fake, client, store: memory() };
};
const own = (id: string, name: string, extra: Partial<OwnScreen['def']> = {}): OwnScreen => ({ id, name, def: { tree: treeOfFilters({ dividendAmount: '>0' }), sort: { key: 'dripUsd', dir: 1 }, show: ['drip', 'dripUsd'], ...extra } });

/** a browser of the owner: its storage, its list, and one sync of it with the sheet */
const browser = (client: SheetsClient, list: OwnScreen[] = []) => {
  const b = {
    store: memory(), list, moved: {} as Record<string, string>,
    side: { current: () => b.list, apply: (o: OwnScreen[], moved: Record<string, string>) => { b.list = o; b.moved = moved; } },
    sync: () => syncScreens(client, b.side, b.store),
    names: () => b.list.map((o) => o.name),
  };
  return b;
};
const inSheet = (fake: ReturnType<typeof fakeSheets>) => (sheetState(fake.tabs)['fidelity_screens'] ?? []).slice(1).filter((row) => row.some((c) => c !== '')).map((row) => [row[0], row[1]]);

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
  test('first run writes the tab: header and one row a screen', async () => {
    const { fake, client } = setup();
    const b = browser(client, [own('own-1', 'Demo'), own('own-2', 'Demo 2')]);
    expect(await b.sync()).toEqual({ kind: 'done', added: 2, updated: 0, removed: 0 });
    const state = sheetState(fake.tabs)['fidelity_screens']!;
    expect(state[0]).toEqual(SCREENS_TAB.columns);
    expect(state.slice(1).map((row) => [row[0], row[1], row[3]])).toEqual([['own-1', 'Demo', 'drip,dripUsd'], ['own-2', 'Demo 2', 'drip,dripUsd']]);
    expect(JSON.parse(String(state[1]![2]))).toEqual({ tree: treeOfFilters({ dividendAmount: '>0' }), sort: { key: 'dripUsd', dir: 1 } });
    expect(JSON.parse(b.store.m.get(SCREENS_SYNCED_KEY)!)).toMatchObject({ sheet: 'book', known: knownOf(b.list) });
  });
  test('a rename updates the row in place, a delete blanks it, nothing else is touched', async () => {
    const { fake, client } = setup();
    const b = browser(client, [own('own-1', 'Demo'), own('own-2', 'Demo 2')]);
    await b.sync();
    b.list = [own('own-1', 'Renamed')];
    expect(await b.sync()).toEqual({ kind: 'done', added: 0, updated: 1, removed: 1 });
    const state = sheetState(fake.tabs)['fidelity_screens']!;
    expect(state[1]![1]).toBe('Renamed');
    expect((state[2] ?? []).every((c) => c === '')).toBe(true);
  });
  test('the same list again writes nothing', async () => {
    const { fake, client } = setup();
    const b = browser(client, [own('own-1', 'Demo')]);
    await b.sync();
    const before = fake.calls.filter((c) => c.method !== 'GET').length;
    expect(await b.sync()).toEqual({ kind: 'done', added: 0, updated: 0, removed: 0 });
    expect(fake.calls.filter((c) => c.method !== 'GET').length).toBe(before);
  });
  test('a new browser with no screens takes them from the sheet', async () => {
    const { client } = setup();
    await browser(client, [own('own-1', 'Demo')]).sync();
    const b = browser(client);
    expect(await b.sync()).toEqual({ kind: 'done', added: 0, updated: 0, removed: 0 });
    expect(b.list).toEqual([own('own-1', 'Demo')]);
  });
  test('the last screen deleted by hand goes from the tab too and does not come back', async () => {
    const { fake, client } = setup();
    const b = browser(client, [own('own-1', 'Demo')]);
    await b.sync();
    b.list = [];
    expect(await b.sync()).toEqual({ kind: 'done', added: 0, updated: 0, removed: 1 });
    expect(inSheet(fake)).toEqual([]);
    await b.sync();
    expect(b.list).toEqual([]);
  });
  test('a failure is reported, not thrown', async () => {
    setRetrySleep(async () => {});
    try {
      const bad = new SheetsClient({ fetch: async () => new Response('{}', { status: 500 }), getToken: async () => 't', spreadsheetId: 'book' });
      expect((await browser(bad, [own('own-1', 'Demo')]).sync()).kind).toBe('failed');
    } finally { setRetrySleep(); }
  });
});

describe('a list lost by the browser is not a list deleted by the owner', () => {
  const two = [own('own-1', 'Demo'), own('own-2', 'Demo 2')];
  const lost = async (lose: (b: ReturnType<typeof browser>) => void, left: OwnScreen[] = []) => {
    const { fake, client } = setup();
    const b = browser(client, two.slice());
    b.store.setItem(KEY, JSON.stringify({ screensOwn: two }));
    await b.sync();
    lose(b);
    b.list = left; // the page after its reload
    const r = await b.sync();
    expect(r).toMatchObject({ kind: 'done', removed: 0 });
    return { fake, b };
  };
  test('Reset', async () => {
    let reloaded = false;
    const { fake, b } = await lost((x) => resetView(x.store, () => { reloaded = true; }));
    expect(reloaded).toBe(true);
    expect(b.list).toEqual(two);
    expect(inSheet(fake)).toEqual([['own-1', 'Demo'], ['own-2', 'Demo 2']]);
  });
  test('a saved view that is broken, missing, or holds a screen that cannot be read', async () => {
    for (const text of ['{broken', null, '{}', JSON.stringify({ screensOwn: [two[0], { id: 'own-2', name: 'Demo 2' }] })]) {
      const { fake, b } = await lost((x) => { if (text === null) x.store.removeItem(KEY); else x.store.setItem(KEY, text); forgetLostScreens(x.store); });
      expect(b.list).toEqual(two);
      expect(inSheet(fake).length).toBe(2);
    }
  });
  test('a list that reads well keeps the last sync, so a delete right before a reload still counts', () => {
    const s = memory();
    s.setItem(SCREENS_SYNCED_KEY, 'x');
    s.setItem(KEY, JSON.stringify({ screensOwn: [] }));
    forgetLostScreens(s);
    expect(s.getItem(SCREENS_SYNCED_KEY)).toBe('x');
  });
  test('Import of a file without screens, and of a file with another one', async () => {
    const none = await lost((x) => applySettings({ [KEY]: JSON.stringify({ screensOwn: [] }) }, x.store));
    expect(none.b.list).toEqual(two);
    expect(inSheet(none.fake).length).toBe(2);
    const other = await lost((x) => applySettings({ [KEY]: '{}' }, x.store), [own('own-1', 'Other')]);
    expect(other.b.names().sort()).toEqual(['Demo', 'Demo 2', 'Other']);
    expect(inSheet(other.fake).length).toBe(3);
  });
  test('an import without the view leaves the last sync alone', () => {
    const s = memory();
    s.setItem(SCREENS_SYNCED_KEY, 'x');
    applySettings({ 'accounts.lang': 'ru' }, s);
    expect(s.getItem(SCREENS_SYNCED_KEY)).toBe('x');
  });
  test('the mark of before (only the spreadsheet id) deletes nothing', async () => {
    const { fake, b } = await lost((x) => x.store.setItem(SCREENS_SYNCED_KEY, 'book'), [two[0]!]);
    expect(b.list).toEqual(two);
    expect(inSheet(fake).length).toBe(2);
  });
  test('a tab that was removed from the spreadsheet is written again', async () => {
    const { fake, client } = setup();
    const b = browser(client, two.slice());
    await b.sync();
    delete fake.tabs['fidelity_screens'];
    const later = new SheetsClient({ fetch: fake.fetch, getToken: async () => 't', spreadsheetId: 'book' });
    await syncScreens(later, b.side, b.store);
    expect(b.list).toEqual(two);
    expect(inSheet(fake).length).toBe(2);
  });
});

describe('two browsers', () => {
  const pair = async () => {
    const { fake, client } = setup();
    const x = browser(client, [own('own-1', 'One')]);
    await x.sync();
    const y = browser(client);
    await y.sync();
    return { fake, x, y };
  };
  test('a screen added in one is taken by the other, a delete in one reaches the other', async () => {
    const { fake, x, y } = await pair();
    x.list = x.list.concat(own('own-2', 'Two'));
    await x.sync();
    expect(await y.sync()).toMatchObject({ removed: 0 });
    expect(y.names()).toEqual(['One', 'Two']);
    expect(inSheet(fake)).toEqual([['own-1', 'One'], ['own-2', 'Two']]);
    y.list = y.list.filter((o) => o.name !== 'One');
    expect(await y.sync()).toMatchObject({ removed: 1 });
    expect(inSheet(fake)).toEqual([['own-2', 'Two']]);
    expect(await x.sync()).toMatchObject({ added: 0 });
    expect(x.names()).toEqual(['Two']);
  });
  test('different screens saved under the same id in both: both stay, the later one gets a new id', async () => {
    const { fake, x, y } = await pair();
    x.list = x.list.concat(own('own-2', 'Two'));
    y.list = y.list.concat(own('own-2', 'Other'));
    await x.sync();
    await y.sync();
    expect(y.moved).toEqual({ 'own-2': 'own-3' });
    await x.sync();
    expect(inSheet(fake)).toEqual([['own-1', 'One'], ['own-2', 'Two'], ['own-3', 'Other']]);
    expect(x.names().sort()).toEqual(['One', 'Other', 'Two']);
    expect(y.names().sort()).toEqual(['One', 'Other', 'Two']);
  });
  test('an edit in one reaches the other; edited here and deleted there: the edit stays', async () => {
    const { fake, x, y } = await pair();
    x.list = [own('own-1', 'Renamed')];
    await x.sync();
    await y.sync();
    expect(y.names()).toEqual(['Renamed']);
    x.list = [];
    await x.sync();
    y.list = [own('own-1', 'Edited')];
    await y.sync();
    expect(y.names()).toEqual(['Edited']);
    expect(inSheet(fake)).toEqual([['own-1', 'Edited']]);
  });
  test('a write that failed loses nothing: the next run finishes it', async () => {
    const { fake, x, y } = await pair();
    x.list = x.list.concat(own('own-2', 'Two'));
    await x.sync();
    y.list = [own('own-3', 'Three')]; // One deleted, Three added
    fake.failures.push({ when: (c) => c.method !== 'GET', status: 403 });
    expect((await y.sync()).kind).toBe('failed');
    expect(y.names().sort()).toEqual(['Three', 'Two']);
    await y.sync();
    expect(y.names().sort()).toEqual(['Three', 'Two']);
    expect(inSheet(fake).map((r) => r[1]).sort()).toEqual(['Three', 'Two']);
  });
});

test('two tabs of one browser: the old tab takes the list the new one saved and deletes nothing', async () => {
  const { fake, client } = setup();
  const kept = prefs.get();
  try {
    const one = own('own-1', 'One');
    const list = [one, own('own-2', 'Two')];
    setPrefs({ screensOwn: [one], tab: 'summary' }); // this tab was opened before Two
    const fresh = browser(client, list);
    await fresh.sync();
    fresh.store.setItem(KEY, JSON.stringify({ screensOwn: list, tab: 'positions' }));
    const side = { current: () => { adoptStoredScreens(fresh.store); return prefs.get().screensOwn; }, apply: (o: OwnScreen[]) => setPrefs({ screensOwn: o }) };
    expect(await syncScreens(client, side, fresh.store)).toEqual({ kind: 'done', added: 0, updated: 0, removed: 0 });
    expect(inSheet(fake).length).toBe(2);
    expect(prefs.get().screensOwn).toEqual(list);
    expect(prefs.get().tab).toBe('summary'); // the page of this tab stays
    // a broken or missing text says nothing about the list
    fresh.store.setItem(KEY, '{broken');
    adoptStoredScreens(fresh.store);
    fresh.store.removeItem(KEY);
    adoptStoredScreens(fresh.store);
    expect(prefs.get().screensOwn).toEqual(list);
  } finally { prefs.set(kept); }
});

test('ownPatch: the edits and the selection follow a new id, the edits of a deleted screen go', () => {
  const def = own('own-1', 'A').def;
  expect(ownPatch({ screenDrafts: { drips: def, 'own-1': def, 'own-2': def }, screenPick: ['drips', 'own-2'] }, [own('own-3', 'B')], { 'own-2': 'own-3' }))
    .toEqual({ screensOwn: [own('own-3', 'B')], screenDrafts: { drips: def, 'own-3': def }, screenPick: ['drips', 'own-3'] });
});

describe('autoScreens', () => {
  test('writes the current list, loads the sheet into an empty browser, skips an unchanged list', async () => {
    const { fake, client } = setup();
    const b = browser(client, [own('own-1', 'Demo')]);
    const seen: string[] = [];
    await autoScreens(() => client, b.side, (r) => seen.push(r.kind), b.store);
    expect(seen).toEqual(['done']);
    const calls = fake.calls.length;
    await autoScreens(() => client, b.side, (r) => seen.push(r.kind), b.store);
    expect(seen).toEqual(['done']);
    expect(fake.calls.length).toBe(calls);
    const fresh = browser(client);
    await autoScreens(() => client, fresh.side, (r) => seen.push(r.kind), fresh.store);
    expect(seen).toEqual(['done', 'done']);
    expect(fresh.list).toEqual([own('own-1', 'Demo')]);
  });
  test('a screen saved while a run is reading is written by the same run or the next, never lost', async () => {
    const { fake, client } = setup();
    const b = browser(client, [own('own-1', 'Demo')]);
    const run = autoScreens(() => client, b.side, () => {}, b.store);
    b.list = b.list.concat(own('own-2', 'Demo 2'));
    void autoScreens(() => client, b.side, () => {}, b.store);
    await run;
    expect(inSheet(fake)).toEqual([['own-1', 'Demo'], ['own-2', 'Demo 2']]);
  });
});
