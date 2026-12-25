/// <reference lib="esnext" />
// The pages of the viewer as one table (owner 2026-12-03: "we will show only available pages for certain acc, if there are
// no data then we have nothing to show and we should not"). Two lists:
// - PAGES: the pages of the scope tree, without a source prefix (owner 2026-12-03: "with these All group and or Fidelity
//   and ADP subgroup we would not need [the page prefixes]"); a page is shown only where the scope has data for it
// - REFERENCE_PAGES: the seven pages of today (Fidelity Summary ... ADP Activity), kept as they are for comparing the new
//   numbers with them (owner 2026-12-03: "requirement for site map and having previous pages versions backup in this
//   sitemap should remain"): reached from the site map at their own addresses, never saved as the page to open
import type { Shelter } from '../../shared/tax';
import { t } from './i18n';

// the order of the tabs (owner 2026-12-19: Closed before Income, Watchlists after Taxes; 2026-12-21: Summary, Metrics, Categories, Growth analytics, Dividends analytics, Dividend calendar and Taxes are one scrolling page (app/page-chain.ts) and stand before Positions); `activity` is the page of the
// dividends and the interest, its page id, its address and the saved choices keep the old name and show as Income
export const PAGES = ['summary', 'metrics', 'categories', 'growth', 'rating', 'dividends', 'calendar', 'taxes', 'positions', 'closed', 'activity', 'quality', 'dip', 'defunds', 'reports', 'salary'] as const;
export type Page = (typeof PAGES)[number];

/** the name of a page in the tabs (no source in it: the strip says which accounts are shown) */
export const pageName = (page: Page): string => ({ summary: t('Summary'), positions: t('Positions'), categories: t('Categories'), closed: t('Closed'), activity: t('Income'), dividends: t('Dividends analytics'), calendar: t('Dividend calendar'), growth: t('Growth analytics'), quality: t('Quality'), dip: t('Find the Dip'), defunds: t('Defunds'), rating: t('Top dividend stocks'), metrics: t('Metrics'), reports: t('Watchlists'), taxes: t('Taxes'), salary: t('Salary') })[page];

// leaf ids of the scope tree: a Fidelity account by its number, the ADP 401k, the ADP Workforce pay (later)
export const LEAF_401K = 'adp:401k';
export const LEAF_PAY = 'adp:pay';
export const FIDELITY_LEAF = 'fidelity:';
const isFidelityLeaf = (id: string): boolean => id.startsWith(FIDELITY_LEAF);

/** what the shown accounts hold: the facts the pages are chosen by */
interface PageFacts { fidelity: boolean; taxable: boolean; roth: boolean; k401: boolean; pay: boolean; closed: boolean }

/**
 * The facts of the shown leaves. A Fidelity account is taxable when it shelters nothing (shared/tax.ts shelterOf), a
 * Roth when its earnings are tax-free; another retirement account (tax-deferred) is neither. `closed`: the numbers of the
 * Fidelity accounts with a closed position in the realized store (app/closed-page.ts closedAccounts); the Closed page is
 * shown while a shown account is among them, sheltered ones too
 */
export function pageFacts(leaves: ReadonlyArray<{ id: string; shelter?: Shelter | null }>, closed: ReadonlySet<string> = new Set()): PageFacts {
  const fid = leaves.filter((l) => isFidelityLeaf(l.id));
  return {
    fidelity: fid.length > 0,
    taxable: fid.some((l) => !l.shelter),
    roth: fid.some((l) => l.shelter === 'free'),
    k401: leaves.some((l) => l.id === LEAF_401K),
    pay: leaves.some((l) => l.id === LEAF_PAY),
    closed: fid.some((l) => closed.has(l.id.slice(FIDELITY_LEAF.length))),
  };
}

/**
 * The pages with data under the scope, in the order of PAGES: Summary for any account, Categories, Positions and Reports for
 * Fidelity, Closed for Fidelity accounts with closed positions, Interest (activity) for Fidelity or the 401k, Taxes for a taxable account, the 401k or the pay, Salary for the pay only
 */
export function visiblePages(f: PageFacts): Page[] {
  const on: Record<Page, boolean> = { summary: f.fidelity || f.k401, positions: f.fidelity, categories: f.fidelity, closed: f.closed, activity: f.fidelity || f.k401, dividends: f.fidelity, calendar: f.fidelity, growth: f.fidelity, quality: f.fidelity, dip: f.fidelity, defunds: f.fidelity, rating: f.fidelity, metrics: f.fidelity, reports: f.fidelity, taxes: f.taxable || f.k401 || f.pay, salary: f.pay };
  return PAGES.filter((p) => on[p]);
}

/**
 * The saved page is the wanted one; the page drawn is the wanted one while it has data, else the first one that has
 * (Summary whenever there is one), so ticking an account back brings the wanted page back. null: nothing has data
 */
export function openPage<T extends string>(wanted: T, visible: readonly T[]): T | null {
  return visible.indexOf(wanted) >= 0 ? wanted : visible[0] ?? null;
}

/**
 * Taxes shows the Fidelity Taxes cards (the tax added by the taxable accounts) while the scope has a taxable Fidelity
 * account and Fidelity's tax summary has a year, and the pay of the year while the scope has the ADP Workforce pay (the
 * Work leaf stands only while the Workforce read has a year or a W-2, app/pay-taxes.ts); so the Work leaf alone shows
 * Taxes only (the plan: "only ADP Workforce -> only salary and taxes pages"). The 401k section comes later (the plan,
 * PR 9). Salary has no page of its own yet: its numbers are the pay card of Taxes. The other pages as visiblePages says
 */
export function shownPages(f: PageFacts, have: { taxYears: boolean }): Page[] {
  return visiblePages(f).filter((p) => (p === 'taxes' ? (have.taxYears && f.taxable) || f.pay : p !== 'salary'));
}

// the pages of before the tree, in their order (owner 2026-11-29: the pages of one source carry its name, the ADP 401k
// ones after Fidelity's)
export const REFERENCE_TABS = ['summary', 'positions', 'activity', 'reports', 'taxes', 'adpSummary', 'adpActivity'] as const;
export type RefTab = (typeof REFERENCE_TABS)[number];

/** a page of today, kept for comparing: its tab, the source it shows and the new page it becomes */
interface ReferencePage { tab: RefTab; source: 'fidelity' | 'adp'; page: Page }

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
export const referenceName = (tab: RefTab): string => ({ summary: t('Fidelity Summary'), positions: t('Fidelity Positions'), activity: t('Fidelity Activity'), reports: t('Fidelity Watchlists'), taxes: t('Fidelity Taxes'), adpSummary: t('ADP Summary'), adpActivity: t('ADP Activity') })[tab];

/** the source of a page of today: the ADP pages show the 401k's money sources in the strip, the rest the Fidelity accounts */
export const referenceSource = (tab: RefTab): 'fidelity' | 'adp' => REFERENCE_PAGES.find((r) => r.tab === tab)?.source ?? 'fidelity';

/**
 * Today's tabs with data: the ADP pages once the 401k history is there (owner 2026-11-30), the Fidelity ones once
 * Fidelity is read, Fidelity Taxes once its tax summary has a year (owner 2026-12-03)
 */
export function referenceTabs(have: { fidelity: boolean; adp: boolean; taxYears: boolean }): RefTab[] {
  return REFERENCE_PAGES.filter((r) => (r.source === 'adp' ? have.adp : have.fidelity && (r.tab !== 'taxes' || have.taxYears))).map((r) => r.tab);
}

/** a source's last read: its name and the ISO time; `checked`: when the script last looked at it (review FT3), none from an older script */
export interface Read { name: string; at: string; checked?: string }
/**
 * The "As of" right of the tabs (the scope tree plan, 2026-12-03): the oldest read among the sources shown, so no number
 * on the page is newer than it says; null when nothing is shown
 */
export const oldestRead = (reads: readonly Read[]): Read | null => reads.reduce<Read | null>((old, r) => (!old || r.at < old.at ? r : old), null);
