/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The pages table: which pages a scope shows, which one opens, today's seven tabs. Account numbers here are made up
import { expect, test } from 'bun:test';
import { LEAF_401K, LEAF_PAY, PAGES, REFERENCE_PAGES, openPage, pageFacts, pageName, referenceName, referenceSource, referenceTabs, visiblePages } from './pages';
import { MAIN_TABS } from './prefs';

const taxable = { id: 'fidelity:X1', shelter: null };
const roth = { id: 'fidelity:R1', shelter: 'free' as const };
const ira = { id: 'fidelity:T1', shelter: 'deferred' as const };
const k401 = { id: LEAF_401K };
const pay = { id: LEAF_PAY };
const pages = (...leaves: Array<{ id: string; shelter?: 'free' | 'deferred' | null }>) => visiblePages(pageFacts(leaves));

test('the facts of the shown leaves', () => {
  expect(pageFacts([taxable, roth, k401])).toEqual({ fidelity: true, taxable: true, roth: true, k401: true, pay: false });
  expect(pageFacts([ira])).toEqual({ fidelity: true, taxable: false, roth: false, k401: false, pay: false });
  expect(pageFacts([pay])).toEqual({ fidelity: false, taxable: false, roth: false, k401: false, pay: true });
  expect(pageFacts([])).toEqual({ fidelity: false, taxable: false, roth: false, k401: false, pay: false });
});

test('a page shows only where the scope has data for it (the owner\'s tree of 2026-12-03)', () => {
  // All: every page
  expect(pages(taxable, roth, k401, pay)).toEqual(PAGES.slice());
  // Fidelity alone: today's Fidelity pages
  expect(pages(taxable, roth)).toEqual(['summary', 'positions', 'activity', 'reports', 'taxes']);
  // only the Roth IRAs: nothing is taxed, so no Taxes
  expect(pages(roth)).toEqual(['summary', 'positions', 'activity', 'reports']);
  // a traditional IRA: no Taxes either (taxed when taken out)
  expect(pages(ira)).toEqual(['summary', 'positions', 'activity', 'reports']);
  // the 401k alone: Summary, Activity and Taxes (its pre-tax contributions)
  expect(pages(k401)).toEqual(['summary', 'activity', 'taxes']);
  // only ADP Workforce: only the salary and the taxes
  expect(pages(pay)).toEqual(['taxes', 'salary']);
  // the ADP group: the 401k pages and the salary and taxes pages
  expect(pages(k401, pay)).toEqual(['summary', 'activity', 'taxes', 'salary']);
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
  expect(PAGES.map(pageName)).toEqual(['Summary', 'Positions', 'Activity', 'Reports', 'Taxes', 'Salary']);
});

test('today\'s seven pages, in today\'s order, each with its source and its new page', () => {
  expect(REFERENCE_PAGES.map((r) => r.tab)).toEqual(MAIN_TABS.slice());
  expect(MAIN_TABS.map(referenceName)).toEqual(['Fidelity Summary', 'Fidelity Positions', 'Fidelity Activity', 'Fidelity Reports', 'Fidelity Taxes', 'ADP Summary', 'ADP Activity']);
  expect(MAIN_TABS.map(referenceSource)).toEqual(['fidelity', 'fidelity', 'fidelity', 'fidelity', 'fidelity', 'adp', 'adp']);
  expect(REFERENCE_PAGES.map((r) => r.page)).toEqual(['summary', 'positions', 'activity', 'reports', 'taxes', 'summary', 'activity']);
});

test('today\'s tabs: the ADP pages once the 401k is read, Fidelity Taxes once a tax year is read', () => {
  expect(referenceTabs({ adp: false, taxYears: false })).toEqual(['summary', 'positions', 'activity', 'reports']);
  expect(referenceTabs({ adp: true, taxYears: false })).toEqual(['summary', 'positions', 'activity', 'reports', 'adpSummary', 'adpActivity']);
  expect(referenceTabs({ adp: false, taxYears: true })).toEqual(['summary', 'positions', 'activity', 'reports', 'taxes']);
  expect(referenceTabs({ adp: true, taxYears: true })).toEqual(MAIN_TABS.slice());
});
