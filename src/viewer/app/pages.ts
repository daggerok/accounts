/// <reference lib="esnext" />
// The pages of the viewer as one table (owner 2026-12-03: "we will show only available pages for certain acc, if there are
// no data then we have nothing to show and we should not"). Two lists:
// - PAGES: the pages of the scope tree, without a source prefix (owner 2026-12-03: "with these All group and or Fidelity
//   and ADP subgroup we would not need [the page prefixes]"); a page is shown only where the scope has data for it
// - REFERENCE_PAGES: the seven pages of today (Fidelity Summary ... ADP Activity), kept as they are for comparing the new
//   numbers with them (owner 2026-12-03: "requirement for site map and having previous pages versions backup in this
//   sitemap should remain"); until the scope tree takes over they are the tabs the app draws
import type { Shelter } from '../../shared/tax';
import { t } from './i18n';
import type { MainTab } from './prefs';

export const PAGES = ['summary', 'positions', 'activity', 'reports', 'taxes', 'salary'] as const;
export type Page = (typeof PAGES)[number];

/** the name of a page in the tabs (no source in it: the strip says which accounts are shown) */
export const pageName = (page: Page): string => ({ summary: t('Summary'), positions: t('Positions'), activity: t('Activity'), reports: t('Reports'), taxes: t('Taxes'), salary: t('Salary') })[page];

// leaf ids of the scope tree: a Fidelity account by its number, the ADP 401k, the ADP Workforce pay (later)
export const LEAF_401K = 'adp:401k';
export const LEAF_PAY = 'adp:pay';
export const FIDELITY_LEAF = 'fidelity:';
export const isFidelityLeaf = (id: string): boolean => id.startsWith(FIDELITY_LEAF);

/** what the shown accounts hold: the facts the pages are chosen by */
export interface PageFacts { fidelity: boolean; taxable: boolean; roth: boolean; k401: boolean; pay: boolean }

/**
 * The facts of the shown leaves. A Fidelity account is taxable when it shelters nothing (shared/tax.ts shelterOf), a
 * Roth when its earnings are tax-free; another retirement account (tax-deferred) is neither
 */
export function pageFacts(leaves: ReadonlyArray<{ id: string; shelter?: Shelter | null }>): PageFacts {
  const fid = leaves.filter((l) => isFidelityLeaf(l.id));
  return {
    fidelity: fid.length > 0,
    taxable: fid.some((l) => !l.shelter),
    roth: fid.some((l) => l.shelter === 'free'),
    k401: leaves.some((l) => l.id === LEAF_401K),
    pay: leaves.some((l) => l.id === LEAF_PAY),
  };
}

/**
 * The pages with data under the scope, in the order of PAGES: Summary for any account, Positions and Reports for
 * Fidelity, Activity for Fidelity or the 401k, Taxes for a taxable account, the 401k or the pay, Salary for the pay only
 */
export function visiblePages(f: PageFacts): Page[] {
  const on: Record<Page, boolean> = { summary: f.fidelity || f.k401, positions: f.fidelity, activity: f.fidelity || f.k401, reports: f.fidelity, taxes: f.taxable || f.k401 || f.pay, salary: f.pay };
  return PAGES.filter((p) => on[p]);
}

/**
 * The saved page is the wanted one; the page drawn is the wanted one while it has data, else the first one that has
 * (Summary whenever there is one), so ticking an account back brings the wanted page back. null: nothing has data
 */
export function openPage<T extends string>(wanted: T, visible: readonly T[]): T | null {
  return visible.indexOf(wanted) >= 0 ? wanted : visible[0] ?? null;
}

/** a page of today, kept for comparing: its tab, the source it shows and the new page it becomes */
export interface ReferencePage { tab: MainTab; source: 'fidelity' | 'adp'; page: Page }

// the order of today's tabs (owner 2026-11-29: the pages of one source carry its name, the ADP 401k ones after Fidelity's)
export const REFERENCE_PAGES: readonly ReferencePage[] = [
  { tab: 'summary', source: 'fidelity', page: 'summary' },
  { tab: 'positions', source: 'fidelity', page: 'positions' },
  { tab: 'activity', source: 'fidelity', page: 'activity' },
  { tab: 'reports', source: 'fidelity', page: 'reports' },
  { tab: 'taxes', source: 'fidelity', page: 'taxes' },
  { tab: 'adpSummary', source: 'adp', page: 'summary' },
  { tab: 'adpActivity', source: 'adp', page: 'activity' },
];

/** the name of a page of today, its source first (owner 2026-11-29: "Fidelity Summary, Fidelity Positions and Fidelity Activity") */
export const referenceName = (tab: MainTab): string => ({ summary: t('Fidelity Summary'), positions: t('Fidelity Positions'), activity: t('Fidelity Activity'), reports: t('Fidelity Reports'), taxes: t('Fidelity Taxes'), adpSummary: t('ADP Summary'), adpActivity: t('ADP Activity') })[tab];

/** the source of a page of today: the ADP pages show the 401k's money sources in the strip, the rest the Fidelity accounts */
export const referenceSource = (tab: MainTab): 'fidelity' | 'adp' => REFERENCE_PAGES.find((r) => r.tab === tab)?.source ?? 'fidelity';

/**
 * Today's tabs with data: the ADP pages once the 401k history is there (owner 2026-11-30), Fidelity Taxes once Fidelity's
 * tax summary has a year (owner 2026-12-03); the rest always
 */
export function referenceTabs(have: { adp: boolean; taxYears: boolean }): MainTab[] {
  return REFERENCE_PAGES.filter((r) => (r.tab === 'taxes' ? have.taxYears : r.source === 'adp' ? have.adp : true)).map((r) => r.tab);
}
