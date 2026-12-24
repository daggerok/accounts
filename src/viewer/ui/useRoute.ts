/// <reference lib="esnext" />
import { useEffect, useLayoutEffect, useRef } from 'react';
import { pickTab } from '../app/alloc-tab';
import { CUTS } from '../app/categories';
import { askedCategory, shownCategory } from '../app/category-address';
import type { Page, RefTab } from '../app/pages';
import { prefs, setPrefs } from '../app/prefs';
import { hashOf, hashStep, parseHash, routeOf, routeView, scopeIdOf, type Route, type View } from '../app/route';
import type { ScopeWord } from '../app/scope-tree';
import { sharedFromHash, type SharedScreen } from '../app/screen-share';
import { useStore } from './useStore';

/** the draw an address asked for: the same view, page or reference copy (an address with no scope word takes any scope) */
const sameRoute = (asked: Route, drawn: Route): boolean => (asked.kind === 'page' ? drawn.kind === 'page' && drawn.page === asked.page && (!asked.scope || drawn.scope === asked.scope) && (!asked.item || drawn.item === asked.item)
  : asked.kind === 'reference' ? drawn.kind === 'reference' && drawn.tab === asked.tab : drawn.kind === asked.kind);

/** the address of the app with another hash: the path and the query stay (Pages serves the app under /accounts/) */
const urlWith = (hash: string): string => `${location.pathname}${location.search}${hash}`;

/**
 * An address opened: a page of the tree is saved as the wanted page (with its scope when the address names one that is
 * not the shown one already), a reference copy, the site map or the notifications map is only drawn, never saved
 * (owner 2026-12-03: the old pages are reached from the site map, the app opens on a page of the tree)
 */
function take(r: Route, word: ScopeWord | null): void {
  if (r.kind === 'page') setPrefs(r.scope && r.scope !== word ? { tab: r.page, scope: [scopeIdOf(r.scope)] } : { tab: r.page });
  routeView.set(r.kind === 'page' ? { kind: 'page' } : r);
  if (r.kind !== 'page' || r.page !== 'categories') return;
  // an address of one category is for ui/Categories.tsx to open; the address of the page closes the opened one
  askedCategory.set(r.item ?? null);
  if (!r.item) { const { allocTab } = prefs.get(); setPrefs({ allocTab: { ...allocTab, [`categories-open-${pickTab(CUTS, allocTab.categories)}`]: '' } }); }
}

/** a category opened (its word) or closed (undefined) by a click: a step of history of its own, so Back returns */
export function openCategory(item: string | undefined): void {
  const now = parseHash(location.hash);
  const here = now?.kind === 'page' ? now : null;
  const list: Route = { kind: 'page', page: 'categories', scope: here?.scope ?? null };
  // the step Back returns to is the list, also when the tab lit was another part of the one page
  if (item && here?.page !== 'categories') history.replaceState(history.state, '', urlWith(hashOf(list)));
  history.pushState(null, '', urlWith(hashOf(item ? { ...list, item } : list)));
  shownCategory.set(item);
  goPage('categories');
}

/** a page of the tree: the tabs, the logo (All, Summary), a link of the site map; `scope`: node or leaf ids to show */
export function goPage(page: Page, scope?: string[]): void {
  setPrefs(scope ? { tab: page, scope } : { tab: page });
  routeView.set({ kind: 'page' });
}
// a move of the scroll chain (app/page-chain.ts) writes its address over the step in place, so Back keeps walking real clicks
let quiet = false;
/** the next page of the scroll chain: the page changes and the address follows without a new step of history */
export function goChained(page: Page): void { quiet = true; goPage(page); }
/** a reference copy of a page of before the tree (the site map, the tabs of a reference copy) */
export const goReference = (tab: RefTab): void => routeView.set({ kind: 'reference', tab });

/**
 * Keeps the address and what is drawn in step (app/route.ts): on load an address wins over the saved page and is put
 * right in place; a page chosen later adds a step to the history, so Back and Forward walk the pages; the same page
 * under another scope writes over its step; an address typed or walked to opens its page, an unknown one is written
 * over with the one drawn. `tab`: the wanted page; `word`: the scope as an address word, null for a custom choice;
 * `onShared`: gets the screen of a shared link pasted into the open tab (the one of the load is SHARED_AT_LOAD), once
 */
export function useRoute(tab: Page, word: ScopeWord | null, onShared?: (s: SharedScreen) => void): View {
  const view = useStore(routeView);
  const asked = useStore(askedCategory);
  const shownItem = useStore(shownCategory);
  const last = useRef<Route | null>(null);
  // the address found on load, until the draw it asked for is there: the first draw still shows the saved page, and its
  // address must not be written (it would add a step and lose the address)
  const pending = useRef<Route | null>(null);
  const said = useRef(word);
  said.current = word;
  const tell = useRef(onShared);
  tell.current = onShared;
  // before the first paint, so the saved page never flashes before the one in the address
  useLayoutEffect(() => {
    const named = parseHash(location.hash);
    if (named) { pending.current = named; take(named, said.current); }
    const onWalk = () => {
      const shared = sharedFromHash(location.hash);
      if (shared) {
        // the code leaves the address before the page is drawn: popstate and hashchange both come here, and a reload must not read it again
        history.replaceState(history.state, '', urlWith(location.hash.replace(/\?.*$/, '')));
        tell.current?.(shared);
      }
      const r = parseHash(location.hash);
      if (r) { take(r, said.current); last.current = r; return; }
      if (last.current) history.replaceState(history.state, '', urlWith(hashOf(last.current)));
    };
    window.addEventListener('popstate', onWalk);
    window.addEventListener('hashchange', onWalk);
    return () => { window.removeEventListener('popstate', onWalk); window.removeEventListener('hashchange', onWalk); };
  }, []);
  const route = routeOf(view, tab, word, asked ?? shownItem);
  const hash = hashOf(route);
  useEffect(() => {
    if (pending.current && !sameRoute(pending.current, route)) return;
    pending.current = null;
    const prev = last.current;
    last.current = route;
    if (location.hash === hash) return;
    const step = quiet ? 'replace' : hashStep(prev, route);
    quiet = false;
    if (step === 'push') history.pushState(null, '', urlWith(hash));
    else history.replaceState(history.state, '', urlWith(hash));
  }, [hash]);
  return view;
}
