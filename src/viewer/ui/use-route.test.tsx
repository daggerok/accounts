/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The page in the address with the app's own hook (the scope tree plan, 2026-12-03): a reference copy in the address is
// drawn on load but never saved, a page chosen later adds a history step, the same page under another scope writes over
// its step, Back opens the page before, an address typed by hand opens its page and scope
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/#reference/adp-summary' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const wait = () => new Promise((r) => setTimeout(r, 20));

test('a reference copy is drawn from the address and never saved; pages push, a scope writes over, Back and typed addresses work', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { prefs, setPrefs } = await import('../app/prefs');
  const { buildTree, scopeWord } = await import('../app/scope-tree');
  const { useStore } = await import('./useStore');
  const { goPage, goReference, useRoute } = await import('./useRoute');
  const { routeView } = await import('../app/route');
  // made-up accounts and the 401k
  const tree = buildTree({ fidelity: [{ number: 'X0001111', name: 'Alpha', group: 'Investment' }, { number: 'X0002222', name: 'Beta', group: 'Investment' }], k401: true });
  setPrefs({ tab: 'positions', scope: ['all'] });
  const drawn: string[] = [];
  function Page() {
    const pr = useStore(prefs);
    const view = useRoute(pr.tab, scopeWord(tree, pr.scope));
    const what = view.kind === 'page' ? pr.tab : view.kind === 'reference' ? `ref:${view.tab}` : 'sitemap';
    drawn.push(what);
    return <span>{what}</span>;
  }
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const steps = history.length;
  await act(async () => root.render(<Page />));
  // the reference copy in the address is drawn, the saved page stays Positions, the address stays with no new step
  expect(drawn[drawn.length - 1]).toBe('ref:adpSummary');
  expect(prefs.get().tab).toBe('positions');
  expect(location.hash).toBe('#reference/adp-summary');
  expect(history.length).toBe(steps);
  expect(location.pathname).toBe('/accounts/');
  // another reference copy: one step more
  await act(async () => goReference('summary'));
  expect(location.hash).toBe('#reference/fidelity-summary');
  expect(history.length).toBe(steps + 1);
  // a page of the tree: saved, its address with the scope word, one step more
  await act(async () => goPage('reports'));
  expect(prefs.get().tab).toBe('reports');
  expect(location.hash).toBe('#reports/all');
  expect(history.length).toBe(steps + 2);
  // the same page under another scope writes over its step; a custom scope leaves the word out
  await act(async () => setPrefs({ scope: ['fidelity'] }));
  expect(location.hash).toBe('#reports/fidelity');
  await act(async () => setPrefs({ scope: ['fidelity:X0001111'] }));
  expect(location.hash).toBe('#reports');
  expect(history.length).toBe(steps + 2);
  // the site map: one step more; Back: the page before, its saved page drawn
  await act(async () => routeView.set({ kind: 'sitemap' }));
  expect(location.hash).toBe('#sitemap');
  expect(history.length).toBe(steps + 3);
  await act(async () => { history.back(); await wait(); });
  expect(location.hash).toBe('#reports');
  expect(drawn[drawn.length - 1]).toBe('reports');
  await act(async () => { history.back(); await wait(); });
  expect(drawn[drawn.length - 1]).toBe('ref:summary');
  expect(prefs.get().tab).toBe('reports');
  // an address typed by hand opens its page and scope; an unknown one keeps the page and is written over
  await act(async () => { location.hash = '#summary/adp'; window.dispatchEvent(new Event('hashchange')); });
  expect(prefs.get()).toMatchObject({ tab: 'summary', scope: ['adp'] });
  expect(drawn[drawn.length - 1]).toBe('summary');
  await act(async () => { history.replaceState(null, '', '#X10000001'); window.dispatchEvent(new Event('hashchange')); });
  expect(prefs.get().tab).toBe('summary');
  expect(location.hash).toBe('#summary/adp');
  await act(async () => root.unmount());
});

test('an old address of a page of before (an open tab, a bookmark) opens its page of the tree and is written over in place', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { prefs, setPrefs } = await import('../app/prefs');
  const { routeView } = await import('../app/route');
  const { buildTree, scopeWord } = await import('../app/scope-tree');
  const { useStore } = await import('./useStore');
  const { useRoute } = await import('./useRoute');
  const tree = buildTree({ fidelity: [{ number: 'X0001111', name: 'Alpha', group: 'Investment' }, { number: 'X0002222', name: 'Beta', group: 'Investment' }], k401: true });
  const drawn: string[] = [];
  function Page() {
    const pr = useStore(prefs);
    const view = useRoute(pr.tab, scopeWord(tree, pr.scope));
    const what = view.kind === 'page' ? `${pr.tab}:${pr.scope.join(',')}` : view.kind;
    drawn.push(what);
    return <span>{what}</span>;
  }
  // a Fidelity page: its page of the tree under the kept scope (the chosen account stays)
  routeView.set({ kind: 'page' });
  setPrefs({ tab: 'summary', scope: ['fidelity:X0001111'] });
  history.replaceState(null, '', '/accounts/#fidelity-positions');
  document.body.innerHTML = '<div id="root"></div>';
  let root = createRoot(document.getElementById('root')!);
  let steps = history.length;
  await act(async () => root.render(<Page />));
  expect(drawn[drawn.length - 1]).toBe('positions:fidelity:X0001111');
  expect(location.hash).toBe('#positions');
  expect(history.length).toBe(steps);
  await act(async () => root.unmount());
  // an ADP page: its page of the tree under the scope ADP
  setPrefs({ tab: 'positions', scope: ['all'] });
  history.replaceState(null, '', '/accounts/#adp-activity');
  root = createRoot(document.getElementById('root')!);
  steps = history.length;
  await act(async () => root.render(<Page />));
  expect(drawn[drawn.length - 1]).toBe('activity:adp');
  expect(location.hash).toBe('#activity/adp');
  expect(history.length).toBe(steps);
  await act(async () => { await wait(); root.unmount(); });
});

test('a shared link pasted into the open tab opens Positions and hands over its screen once, its code leaves the address', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { prefs, setPrefs } = await import('../app/prefs');
  const { routeView } = await import('../app/route');
  const { NO_TRAP_DEF } = await import('../app/screens');
  const { shareUrl } = await import('../app/screen-share');
  const { useStore } = await import('./useStore');
  const { useRoute } = await import('./useRoute');
  const got: string[] = [];
  function Page() { const pr = useStore(prefs); useRoute(pr.tab, 'all', (s) => got.push(s.name)); return <span>{pr.tab}</span>; }
  const link = (name: string) => new URL(shareUrl({ name, def: NO_TRAP_DEF }, 'https://daggerok.github.io/accounts/')).hash;
  const paste = (hash: string) => act(async () => {
    location.hash = hash;
    // a browser fires both
    window.dispatchEvent(new Event('popstate'));
    window.dispatchEvent(new Event('hashchange'));
    await wait();
  });
  routeView.set({ kind: 'page' });
  setPrefs({ tab: 'summary', scope: ['all'] });
  history.replaceState(null, '', '/accounts/#summary/all');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Page />));
  // from another page
  await paste(link('Demo one'));
  expect(got).toEqual(['Demo one']);
  expect(prefs.get().tab).toBe('positions');
  expect(location.hash).toBe('#positions/all');
  // on Positions already
  await paste(link('Demo two'));
  expect(got).toEqual(['Demo one', 'Demo two']);
  expect(location.hash).not.toContain('?');
  // a broken code is no screen
  await paste('#positions?s=zzz');
  expect(got).toHaveLength(2);
  await act(async () => root.unmount());
});
