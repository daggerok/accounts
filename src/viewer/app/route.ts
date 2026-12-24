/// <reference lib="esnext" />
// The page in the address (owner 2026-12-03, the scope tree plan: "a hash wins on load, a page click writes it"), so a page
// can be bookmarked and Back goes to the page before. The kinds of address:
// - the pages of the scope tree: #<page> or #<page>/<all|fidelity|adp>
// - an opened category (owner 2026-12-22): #categories/<all|fidelity|adp>/<slug>, or #categories/<slug> under the kept scope
// - the seven pages of before the tree (#fidelity-summary ... #adp-activity, written by the app until 2026-12-05 and so
//   kept in every open tab and bookmark): aliases of the pages of the tree, read forever and written over at once. They
//   opened the reference copies in PR 448, so a reload of an open tab landed on a reference copy (owner 2026-12-05: what
//   opened that page?), reverted by PR 465
// - the reference copies of those seven pages: #reference/fidelity-summary ... #reference/adp-activity, reached from the
//   site map only
// - #sitemap, the site map of every page; #notices, the notifications map (owner 2026-12-05, ui/NoticesMap.tsx)
// Never an account number or a group name: only these fixed words ever go into an address
import { createStore } from '../../shared/store';
import { PAGES, REFERENCE_PAGES, type Page, type RefTab } from './pages';
import { ADP, FIDELITY, ROOT, type ScopeWord } from './scope-tree';
import { isOneOf } from '../../shared/one-of';

/** the address of each page of before the tree, an alias of its page of the tree now */
export const OLD_HASH: Readonly<Record<RefTab, string>> = {
  summary: 'fidelity-summary',
  positions: 'fidelity-positions',
  activity: 'fidelity-activity',
  reports: 'fidelity-reports',
  taxes: 'fidelity-taxes',
  adpSummary: 'adp-summary',
  adpActivity: 'adp-activity',
};
/** the address of each reference copy: its old address under reference/ */
const REFERENCE_PREFIX = 'reference/';
export const REFERENCE_HASH: Readonly<Record<RefTab, string>> = Object.fromEntries(Object.entries(OLD_HASH).map(([tab, h]) => [tab, `${REFERENCE_PREFIX}${h}`])) as Record<RefTab, string>;
const SITEMAP_HASH = 'sitemap';
// the notifications map (owner 2026-12-05, ui/NoticesMap.tsx): drawn in place of the page, which stays the saved one
const NOTICES_HASH = 'notices';
export const ROUTE_SCOPES = ['all', 'fidelity', 'adp'] as const;
type RouteScope = ScopeWord;

export type Route =
  | { kind: 'reference'; tab: RefTab }
  | { kind: 'page'; page: Page; scope: RouteScope | null; item?: string }
  | { kind: 'sitemap' }
  | { kind: 'notices' };

/** an address -> the page it names; null for an empty or unknown one (the saved page stays) */
export function parseHash(hash: string): Route | null {
  // a shared screen rides after `?` (app/screen-share.ts): the page is read without it
  let h: string;
  // a broken percent sign (#100%) is an unknown address, not an error page that every reload brings back
  try { h = decodeURIComponent(hash.replace(/\?.*$/, '').replace(/^#\/?/, '')).trim().toLowerCase(); } catch { return null; }
  if (!h) return null;
  if (h === SITEMAP_HASH) return { kind: 'sitemap' };
  if (h === NOTICES_HASH) return { kind: 'notices' };
  const tab = (Object.keys(REFERENCE_HASH) as RefTab[]).find((k) => REFERENCE_HASH[k] === h);
  if (tab) return { kind: 'reference', tab };
  // an old address: the page of the tree it became; an ADP page under the ADP scope, a Fidelity page under the kept scope
  // (the saved choice of accounts stays, app/prefs.ts migrateNav moved it over)
  const old = REFERENCE_PAGES.find((r) => OLD_HASH[r.tab] === h);
  if (old) return { kind: 'page', page: old.page, scope: old.source === 'adp' ? 'adp' : null };
  const [page, scope, ...rest] = h.split('/');
  if (!isOneOf(PAGES, page)) return null;
  if (scope === undefined) return { kind: 'page', page: page as Page, scope: null };
  const scoped = isOneOf(ROUTE_SCOPES, scope) ? scope : null;
  // Categories alone has a third word, the opened category, with or without the scope before it
  const [item, ...more] = scoped ? rest : [scope, ...rest];
  if (more.length || (item !== undefined && (page !== 'categories' || !/^[a-z0-9-]+$/.test(item)))) return null;
  return item === undefined ? { kind: 'page', page: page as Page, scope: scoped } : { kind: 'page', page: page as Page, scope: scoped, item };
}

/** a page -> its address, '#' first */
export function hashOf(route: Route): string {
  if (route.kind === 'sitemap') return `#${SITEMAP_HASH}`;
  if (route.kind === 'notices') return `#${NOTICES_HASH}`;
  if (route.kind === 'reference') return `#${REFERENCE_HASH[route.tab]}`;
  return `#${route.page}${route.scope ? `/${route.scope}` : ''}${route.item ? `/${route.item}` : ''}`;
}

/** what the app draws: a page of the tree (the saved page), a reference copy, the site map or the notifications map */
export type View = { kind: 'page' } | { kind: 'reference'; tab: RefTab } | { kind: 'sitemap' } | { kind: 'notices' };
/** the view of this visit: never saved, so a reference copy or a map is never the page the app opens on */
export const routeView = createStore<View>({ kind: 'page' });

/** the address of what is drawn: the reference copy, a map, or the wanted page with the scope word when there is one */
export function routeOf(view: View, page: Page, scope: RouteScope | null, item?: string): Route {
  if (view.kind !== 'page') return view;
  return page === 'categories' && item ? { kind: 'page', page, scope, item } : { kind: 'page', page, scope };
}

/** the scope word of an address as the kept scope: the node it names */
export const scopeIdOf = (w: RouteScope): string => (w === 'all' ? ROOT : w === 'fidelity' ? FIDELITY : ADP);

/**
 * How the address follows a change: another page, reference copy or map adds a step to the history, so Back
 * walks them; the same page under another scope (or the data coming in) writes over the step in place; the first one too
 */
export function hashStep(prev: Route | null, next: Route): 'push' | 'replace' {
  if (!prev || prev.kind !== next.kind) return prev ? 'push' : 'replace';
  if (prev.kind === 'page' && next.kind === 'page') return prev.page === next.page ? 'replace' : 'push';
  if (prev.kind === 'reference' && next.kind === 'reference') return prev.tab === next.tab ? 'replace' : 'push';
  return 'replace';
}
