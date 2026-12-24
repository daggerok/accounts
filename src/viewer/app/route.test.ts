/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The page in the address: today's pages, the pages of the tree, the site map; never an account number or a group name
import { expect, test } from 'bun:test';
import { PAGES, REFERENCE_TABS as MAIN_TABS } from './pages';
import { OLD_HASH, REFERENCE_HASH, ROUTE_SCOPES, hashOf, hashStep, parseHash, routeOf, scopeIdOf, type Route } from './route';

test('the reference copies of the seven pages of before have their own addresses under reference/, read back to the same copy', () => {
  expect(MAIN_TABS.map((tab) => hashOf({ kind: 'reference', tab }))).toEqual(['#reference/fidelity-summary', '#reference/fidelity-positions', '#reference/fidelity-activity', '#reference/fidelity-reports', '#reference/fidelity-taxes', '#reference/adp-summary', '#reference/adp-activity']);
  MAIN_TABS.forEach((tab) => expect(parseHash(hashOf({ kind: 'reference', tab }))).toEqual({ kind: 'reference', tab }));
});

test('the old addresses of the seven pages (kept in open tabs and bookmarks) open the pages of the tree, never a reference copy', () => {
  // owner 2026-12-05 after PR 448: a reload of an open tab landed on a reference copy (the owner asked what opened that page)
  expect(MAIN_TABS.map((tab) => parseHash(`#${OLD_HASH[tab]}`))).toEqual([
    { kind: 'page', page: 'summary', scope: null },
    { kind: 'page', page: 'positions', scope: null },
    { kind: 'page', page: 'activity', scope: null },
    { kind: 'page', page: 'reports', scope: null },
    { kind: 'page', page: 'taxes', scope: null },
    { kind: 'page', page: 'summary', scope: 'adp' },
    { kind: 'page', page: 'activity', scope: 'adp' },
  ]);
  expect(parseHash('#Fidelity-Positions')).toEqual({ kind: 'page', page: 'positions', scope: null });
});

test('the pages of the tree: #<page> or #<page>/<all|fidelity|adp>; #sitemap', () => {
  PAGES.forEach((page) => {
    expect(parseHash(`#${page}`)).toEqual({ kind: 'page', page, scope: null });
    ROUTE_SCOPES.forEach((scope) => expect(parseHash(hashOf({ kind: 'page', page, scope }))).toEqual({ kind: 'page', page, scope }));
  });
  expect(hashOf({ kind: 'page', page: 'taxes', scope: 'adp' })).toBe('#taxes/adp');
  expect(hashOf({ kind: 'page', page: 'summary', scope: null })).toBe('#summary');
  expect(parseHash('#sitemap')).toEqual({ kind: 'sitemap' });
  expect(hashOf({ kind: 'sitemap' })).toBe('#sitemap');
});

test('#notices is the notifications map: read back, typed by hand, and one step of the history like the site map', () => {
  expect(parseHash('#notices')).toEqual({ kind: 'notices' });
  expect(parseHash('#/Notices ')).toEqual({ kind: 'notices' });
  expect(hashOf({ kind: 'notices' })).toBe('#notices');
  expect(hashOf(routeOf({ kind: 'notices' }, 'positions', 'fidelity'))).toBe('#notices');
  const page: Route = { kind: 'page', page: 'summary', scope: 'all' };
  expect(hashStep(page, { kind: 'notices' })).toBe('push');
  expect(hashStep({ kind: 'notices' }, page)).toBe('push');
  expect(hashStep({ kind: 'sitemap' }, { kind: 'notices' })).toBe('push');
});

test('typed by hand: the case, a leading slash and spaces do not matter; anything else names no page', () => {
  expect(parseHash('#Reference/ADP-Summary')).toEqual({ kind: 'reference', tab: 'adpSummary' });
  expect(parseHash('#ADP-Summary')).toEqual({ kind: 'page', page: 'summary', scope: 'adp' });
  expect(parseHash('#/positions/Fidelity')).toEqual({ kind: 'page', page: 'positions', scope: 'fidelity' });
  expect(parseHash('# summary ')).toEqual({ kind: 'page', page: 'summary', scope: null });
  ['', '#', '#nope', '#reference', '#reference/summary', '#reference/fidelity-summary/all', '#summary/X10000001', '#summary/investment', '#summary/all/more', '#account:X10000001'].forEach((h) => expect(parseHash(h)).toBeNull());
});

test('an opened category: the third word of Categories, with or without the scope; no other page has one', () => {
  expect(parseHash('#categories/all/information-technology')).toEqual({ kind: 'page', page: 'categories', scope: 'all', item: 'information-technology' });
  expect(parseHash('#categories/Communication-Services')).toEqual({ kind: 'page', page: 'categories', scope: null, item: 'communication-services' });
  expect(parseHash('#categories/all')).toEqual({ kind: 'page', page: 'categories', scope: 'all' });
  ['#categories/all/a/b', '#categories/etf/all', '#categories/all/no such', '#positions/all/etf'].forEach((h) => expect(parseHash(h)).toBeNull());
  expect(hashOf(routeOf({ kind: 'page' }, 'categories', 'all', 'funds'))).toBe('#categories/all/funds');
  expect(hashOf(routeOf({ kind: 'page' }, 'categories', null, 'funds'))).toBe('#categories/funds');
  expect(hashOf(routeOf({ kind: 'page' }, 'metrics', 'all', 'funds'))).toBe('#metrics/all');
});

test('an address holds only fixed words, never an account number or a group name', () => {
  const routes: Route[] = MAIN_TABS.map((tab): Route => ({ kind: 'reference', tab }))
    .concat(PAGES.flatMap((page) => [null, ...ROUTE_SCOPES].map((scope): Route => ({ kind: 'page', page, scope }))), [{ kind: 'sitemap' }, { kind: 'notices' }]);
  routes.forEach((r) => expect(hashOf(r)).toMatch(/^#[a-z]+(\/[a-z]+(-[a-z]+)?)?$/));
  expect(Object.values(REFERENCE_HASH).concat(Object.values(OLD_HASH)).every((h) => !/\d/.test(h))).toBe(true);
});

test('the address of what is drawn: the wanted page with its scope word, a reference copy, the site map', () => {
  expect(hashOf(routeOf({ kind: 'page' }, 'positions', 'fidelity'))).toBe('#positions/fidelity');
  expect(hashOf(routeOf({ kind: 'page' }, 'summary', null))).toBe('#summary');
  expect(hashOf(routeOf({ kind: 'reference', tab: 'adpActivity' }, 'summary', 'all'))).toBe('#reference/adp-activity');
  expect(hashOf(routeOf({ kind: 'sitemap' }, 'summary', 'all'))).toBe('#sitemap');
  expect(ROUTE_SCOPES.map(scopeIdOf)).toEqual(['all', 'fidelity', 'adp']);
});

test('another page adds a step to the history, the same page under another scope writes over it', () => {
  const page = (p: 'summary' | 'activity', scope: 'all' | 'adp' | null = null): Route => ({ kind: 'page', page: p, scope });
  expect(hashStep(null, page('summary'))).toBe('replace');
  expect(hashStep(page('summary'), page('activity'))).toBe('push');
  expect(hashStep(page('summary', 'all'), page('summary', 'adp'))).toBe('replace');
  expect(hashStep(page('summary'), { kind: 'sitemap' })).toBe('push');
  expect(hashStep({ kind: 'reference', tab: 'summary' }, { kind: 'reference', tab: 'adpSummary' })).toBe('push');
  expect(hashStep({ kind: 'reference', tab: 'summary' }, { kind: 'reference', tab: 'summary' })).toBe('replace');
  expect(hashStep({ kind: 'sitemap' }, page('summary'))).toBe('push');
});

test('a shared screen after ? opens the page and leaves the scope as it is', () => {
  expect(parseHash('#positions?s=abc')).toEqual({ kind: 'page', page: 'positions', scope: null });
  expect(parseHash('#positions/all?s=abc')).toEqual({ kind: 'page', page: 'positions', scope: 'all' });
});

test('an address with a broken percent sign is an unknown one, never an error', () => {
  ['#100%', '#%', '#%E0%A4%A', '#positions/%'].forEach((h) => expect(parseHash(h)).toBeNull());
  expect(parseHash('#positions%2Fall')).toEqual({ kind: 'page', page: 'positions', scope: 'all' });
});
