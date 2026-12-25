/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The pages table: which pages a scope shows, which one opens, today's seven tabs. Account numbers here are made up
import { expect, test } from 'bun:test';
import { LEAF_401K, LEAF_PAY, PAGES, REFERENCE_PAGES, REFERENCE_TABS as MAIN_TABS, oldestRead, openPage, pageFacts, pageName, referenceName, referenceSource, referenceTabs, shownPages, visiblePages } from './pages';

const taxable = { id: 'fidelity:X1', shelter: null };
const roth = { id: 'fidelity:R1', shelter: 'free' as const };
const ira = { id: 'fidelity:T1', shelter: 'deferred' as const };
const k401 = { id: LEAF_401K };
const pay = { id: LEAF_PAY };
// every Fidelity account has closed positions here; closed-page.test.ts covers the accounts that have none
const EVERY_CLOSED = { has: () => true } as unknown as ReadonlySet<string>;
const pages = (...leaves: Array<{ id: string; shelter?: 'free' | 'deferred' | null }>) => visiblePages(pageFacts(leaves, EVERY_CLOSED));

test('the facts of the shown leaves', () => {
  expect(pageFacts([taxable, roth, k401])).toEqual({ fidelity: true, taxable: true, roth: true, k401: true, pay: false, closed: false });
  expect(pageFacts([ira])).toEqual({ fidelity: true, taxable: false, roth: false, k401: false, pay: false, closed: false });
  expect(pageFacts([pay])).toEqual({ fidelity: false, taxable: false, roth: false, k401: false, pay: true, closed: false });
  expect(pageFacts([])).toEqual({ fidelity: false, taxable: false, roth: false, k401: false, pay: false, closed: false });
});

test('a page shows only where the scope has data for it (the owner\'s tree of 2026-12-03)', () => {
  // All: every page
  expect(pages(taxable, roth, k401, pay)).toEqual(PAGES.slice());
  // Fidelity alone: today's Fidelity pages
  expect(pages(taxable, roth)).toEqual(['summary', 'metrics', 'categories', 'growth', 'rating', 'dividends', 'calendar', 'taxes', 'positions', 'closed', 'activity', 'quality', 'dip', 'defunds', 'reports']);
  // only the Roth IRAs: nothing is taxed, so no Taxes
  expect(pages(roth)).toEqual(['summary', 'metrics', 'categories', 'growth', 'rating', 'dividends', 'calendar', 'positions', 'closed', 'activity', 'quality', 'dip', 'defunds', 'reports']);
  // a traditional IRA: no Taxes either (taxed when taken out)
  expect(pages(ira)).toEqual(['summary', 'metrics', 'categories', 'growth', 'rating', 'dividends', 'calendar', 'positions', 'closed', 'activity', 'quality', 'dip', 'defunds', 'reports']);
  // the 401k alone: Summary, Activity and Taxes (its pre-tax contributions)
  expect(pages(k401)).toEqual(['summary', 'taxes', 'activity']);
  // only ADP Workforce: only the salary and the taxes
  expect(pages(pay)).toEqual(['taxes', 'salary']);
  // the ADP group: the 401k pages and the salary and taxes pages
  expect(pages(k401, pay)).toEqual(['summary', 'taxes', 'activity', 'salary']);
  expect(pages()).toEqual([]);
});

test('the wanted page opens while it has data, else the first one that has, else none', () => {
  expect(openPage('positions', ['summary', 'positions'])).toBe('positions');
  expect(openPage('positions', ['summary', 'activity'])).toBe('summary');
  expect(openPage('salary', ['taxes', 'salary'])).toBe('salary');
  expect(openPage('summary', ['taxes', 'salary'])).toBe('taxes');
  expect(openPage('summary', [])).toBeNull();
});

test('every page has a name without a source', () => {
  expect(PAGES.map(pageName)).toEqual(['Summary', 'Metrics', 'Categories', 'Growth analytics', 'Top dividend stocks', 'Dividends analytics', 'Dividend calendar', 'Taxes', 'Positions', 'Closed', 'Income', 'Quality', 'Find the Dip', 'Defunds', 'Watchlists', 'Salary']);
});

test('today\'s seven pages, in today\'s order, each with its source and its new page', () => {
  expect(REFERENCE_PAGES.map((r) => r.tab)).toEqual(MAIN_TABS.slice());
  expect(MAIN_TABS.map(referenceName)).toEqual(['Fidelity Summary', 'Fidelity Positions', 'Fidelity Activity', 'Fidelity Watchlists', 'Fidelity Taxes', 'ADP Summary', 'ADP Activity']);
  expect(MAIN_TABS.map(referenceSource)).toEqual(['fidelity', 'fidelity', 'fidelity', 'fidelity', 'fidelity', 'adp', 'adp']);
  expect(REFERENCE_PAGES.map((r) => r.page)).toEqual(['summary', 'positions', 'activity', 'reports', 'taxes', 'summary', 'activity']);
});

test('today\'s tabs: the ADP pages once the 401k is read, the Fidelity ones once Fidelity is, Fidelity Taxes once a tax year is read', () => {
  expect(referenceTabs({ fidelity: true, adp: false, taxYears: false })).toEqual(['summary', 'positions', 'activity', 'reports']);
  expect(referenceTabs({ fidelity: true, adp: true, taxYears: false })).toEqual(['summary', 'positions', 'activity', 'reports', 'adpSummary', 'adpActivity']);
  expect(referenceTabs({ fidelity: true, adp: false, taxYears: true })).toEqual(['summary', 'positions', 'activity', 'reports', 'taxes']);
  expect(referenceTabs({ fidelity: true, adp: true, taxYears: true })).toEqual(MAIN_TABS.slice());
  expect(referenceTabs({ fidelity: false, adp: true, taxYears: true })).toEqual(['adpSummary', 'adpActivity']);
});

test('the tabs drawn now: Taxes for a taxable account with a tax year read, or for the ADP Workforce pay; no Salary page yet', () => {
  const tabs = (have: boolean, ...leaves: Array<{ id: string; shelter?: 'free' | 'deferred' | null }>) => shownPages(pageFacts(leaves, EVERY_CLOSED), { taxYears: have });
  expect(tabs(true, taxable, roth, k401, pay)).toEqual(['summary', 'metrics', 'categories', 'growth', 'rating', 'dividends', 'calendar', 'taxes', 'positions', 'closed', 'activity', 'quality', 'dip', 'defunds', 'reports']);
  expect(tabs(false, taxable, k401)).toEqual(['summary', 'metrics', 'categories', 'growth', 'rating', 'dividends', 'calendar', 'positions', 'closed', 'activity', 'quality', 'dip', 'defunds', 'reports']);
  expect(tabs(true, k401)).toEqual(['summary', 'activity']);
  expect(tabs(true, roth)).toEqual(['summary', 'metrics', 'categories', 'growth', 'rating', 'dividends', 'calendar', 'positions', 'closed', 'activity', 'quality', 'dip', 'defunds', 'reports']);
});

test('the Work leaf (ADP Workforce pay): alone only Taxes; it brings Taxes to any scope, with or without a Fidelity tax year', () => {
  const tabs = (have: boolean, ...leaves: Array<{ id: string; shelter?: 'free' | 'deferred' | null }>) => shownPages(pageFacts(leaves, EVERY_CLOSED), { taxYears: have });
  // Work alone (the plan: "only ADP Workforce -> only salary and taxes pages"; Salary is the pay card of Taxes for now)
  expect(tabs(true, pay)).toEqual(['taxes']);
  expect(tabs(false, pay)).toEqual(['taxes']);
  // the ADP group: the 401k pages and Taxes
  expect(tabs(false, k401, pay)).toEqual(['summary', 'taxes', 'activity']);
  // no taxable Fidelity account or no tax year read: Taxes stays for the pay
  expect(tabs(true, roth, pay)).toEqual(['summary', 'metrics', 'categories', 'growth', 'rating', 'dividends', 'calendar', 'taxes', 'positions', 'closed', 'activity', 'quality', 'dip', 'defunds', 'reports']);
  expect(tabs(false, taxable, k401, pay)).toEqual(['summary', 'metrics', 'categories', 'growth', 'rating', 'dividends', 'calendar', 'taxes', 'positions', 'closed', 'activity', 'quality', 'dip', 'defunds', 'reports']);
  expect(openPage('positions', tabs(true, pay))).toBe('taxes');
});

test('As of: the oldest read among the sources shown', () => {
  expect(oldestRead([{ name: 'Fidelity', at: '2026-12-03T17:04:00Z' }, { name: 'ADP 401k', at: '2026-12-02T23:10:00Z' }])).toEqual({ name: 'ADP 401k', at: '2026-12-02T23:10:00Z' });
  expect(oldestRead([{ name: 'Fidelity', at: '2026-12-03T17:04:00Z' }])!.name).toBe('Fidelity');
  expect(oldestRead([])).toBeNull();
});
