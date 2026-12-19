/// <reference lib="esnext" />
// The site map (owner 2026-12-03: "requirement for site map and having previous pages versions backup in this sitemap
// should remain, just in case we will want to check and compare your new calculations with our newly created pages"):
// every page of the tree with the scopes it has data under, and the reference copies of the pages of before the tree.
// Pure: ui/SiteMap.tsx draws it
import { PAGES, REFERENCE_PAGES, pageFacts, referenceTabs, shownPages, type Page, type RefTab } from './pages';
import { scopeIdOf } from './route';
import { ADP, FIDELITY, leafNodes, nodeOf, shownLeaves, tickedOf, type ScopeNode, type ScopeWord } from './scope-tree';

/** a page of the tree and the scope words it has data under (All first, then each source read) */
interface MapPage { page: Page; scopes: ScopeWord[] }

/** the pages of the tree with their scopes; a page with no data under any scope is left out */
export function mapPages(root: ScopeNode, have: { taxYears: boolean; closed?: ReadonlySet<string> }): MapPage[] {
  const words: ScopeWord[] = (['all', 'fidelity', 'adp'] as const).filter((w) => w === 'all' || !!nodeOf(root, w === 'fidelity' ? FIDELITY : ADP));
  const shown = new Map(words.map((w) => [w, shownPages(pageFacts(leafNodes(root, shownLeaves(root, tickedOf(root, [scopeIdOf(w)]))), have.closed), have)] as [ScopeWord, Page[]]));
  return PAGES.map((page) => ({ page, scopes: words.filter((w) => shown.get(w)!.indexOf(page) >= 0) })).filter((p) => p.scopes.length > 0);
}

/** a reference copy: its tab, whether it has data here, and the page of the tree with the scope to compare it with */
interface MapReference { tab: RefTab; has: boolean; page: Page; scope: ScopeWord }

/** every reference copy in today's order, each with data or not (a page with none is listed, greyed) */
export function mapReferences(have: { fidelity: boolean; adp: boolean; taxYears: boolean }): MapReference[] {
  const on = referenceTabs(have);
  return REFERENCE_PAGES.map((r) => ({ tab: r.tab, has: on.indexOf(r.tab) >= 0, page: r.page, scope: r.source }));
}
