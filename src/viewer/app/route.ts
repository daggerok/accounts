/// <reference lib="esnext" />
// The page in the address (owner 2026-12-03, the scope tree plan: "a hash wins on load, a page click writes it"), so a page
// can be bookmarked and Back goes to the page before. Three kinds of address:
// - today's seven pages, kept forever as the addresses of the reference copies: #fidelity-summary ... #adp-activity
// - the pages of the scope tree: #<page> or #<page>/<all|fidelity|adp> (drawn once the tree takes over)
// - #sitemap, reserved for the site map of every page
// Never an account number or a group name: only these fixed words ever go into an address
import { PAGES, type Page } from './pages';
import type { MainTab } from './prefs';

/** the address of each page of today */
export const REFERENCE_HASH: Readonly<Record<MainTab, string>> = {
  summary: 'fidelity-summary',
  positions: 'fidelity-positions',
  activity: 'fidelity-activity',
  reports: 'fidelity-reports',
  taxes: 'fidelity-taxes',
  adpSummary: 'adp-summary',
  adpActivity: 'adp-activity',
};
export const SITEMAP_HASH = 'sitemap';
// the notifications map (owner 2026-12-05, ui/NoticesMap.tsx): drawn over the saved page, which it never changes
export const NOTICES_HASH = 'notices';
export const isNoticesHash = (hash: string): boolean => decodeURIComponent(hash.replace(/^#\/?/, '')).trim().toLowerCase() === NOTICES_HASH;
export const ROUTE_SCOPES = ['all', 'fidelity', 'adp'] as const;
export type RouteScope = (typeof ROUTE_SCOPES)[number];

export type Route =
  | { kind: 'reference'; tab: MainTab }
  | { kind: 'page'; page: Page; scope: RouteScope | null }
  | { kind: 'sitemap' };

/** an address -> the page it names; null for an empty or unknown one (the saved page stays) */
export function parseHash(hash: string): Route | null {
  const h = decodeURIComponent(hash.replace(/^#\/?/, '')).trim().toLowerCase();
  if (!h) return null;
  if (h === SITEMAP_HASH) return { kind: 'sitemap' };
  const tab = (Object.keys(REFERENCE_HASH) as MainTab[]).find((k) => REFERENCE_HASH[k] === h);
  if (tab) return { kind: 'reference', tab };
  const [page, scope, ...rest] = h.split('/');
  if (rest.length || (PAGES as readonly string[]).indexOf(page!) < 0) return null;
  if (scope === undefined) return { kind: 'page', page: page as Page, scope: null };
  return (ROUTE_SCOPES as readonly string[]).indexOf(scope) >= 0 ? { kind: 'page', page: page as Page, scope: scope as RouteScope } : null;
}

/** a page -> its address, '#' first */
export function hashOf(route: Route): string {
  if (route.kind === 'sitemap') return `#${SITEMAP_HASH}`;
  if (route.kind === 'reference') return `#${REFERENCE_HASH[route.tab]}`;
  return `#${route.page}${route.scope ? `/${route.scope}` : ''}`;
}

/**
 * What the address does to the saved page while the app draws today's pages: the page of today it names, or null (none,
 * unknown, or an address of a page that is not drawn yet: the saved page stays and the address follows it)
 */
export const tabOfHash = (hash: string): MainTab | null => {
  const r = parseHash(hash);
  return r && r.kind === 'reference' ? r.tab : null;
};

/** the address to write for the saved page, or null when the address already says it */
export function hashToWrite(current: string, tab: MainTab): string | null {
  const want = hashOf({ kind: 'reference', tab });
  return current === want ? null : want;
}
