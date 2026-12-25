/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The site map: the pages of the tree with their scopes, the reference copies of before the tree. Names are made up
import { expect, test } from 'bun:test';
import { mapPages, mapReferences } from './sitemap';
import { buildTree } from './scope-tree';

const FID = [{ number: 'A1', name: 'Joint', group: 'Investment', type: 'Brokerage' }, { number: 'R1', name: 'Kid ROTH IRA', group: 'Retirement', type: 'ROTH IRA' }];

test('the pages of the tree with the scopes they have data under', () => {
  const both = buildTree({ fidelity: FID, k401: true });
  expect(mapPages(both, { taxYears: true })).toEqual([
    { page: 'summary', scopes: ['all', 'fidelity', 'adp'] },
    { page: 'metrics', scopes: ['all', 'fidelity'] },
    { page: 'categories', scopes: ['all', 'fidelity'] },
    { page: 'growth', scopes: ['all', 'fidelity'] },
    { page: 'rating', scopes: ['all', 'fidelity'] },
    { page: 'dividends', scopes: ['all', 'fidelity'] },
    { page: 'calendar', scopes: ['all', 'fidelity'] },
    { page: 'taxes', scopes: ['all', 'fidelity'] },
    { page: 'positions', scopes: ['all', 'fidelity'] },
    { page: 'activity', scopes: ['all', 'fidelity', 'adp'] },
    { page: 'quality', scopes: ['all', 'fidelity'] },
    { page: 'dip', scopes: ['all', 'fidelity'] },
    { page: 'defunds', scopes: ['all', 'fidelity'] },
    { page: 'reports', scopes: ['all', 'fidelity'] },
  ]);
  // the Closed tab comes with a closed position of a shown Fidelity account, before Interest
  expect(mapPages(both, { taxYears: true, closed: new Set([FID[0]!.number]) }).map((p) => [p.page, p.scopes])).toContainEqual(['closed', ['all', 'fidelity']]);
  // no tax year read: no Taxes; only the 401k read: its two pages under All and ADP
  expect(mapPages(both, { taxYears: false }).map((p) => p.page)).toEqual(['summary', 'metrics', 'categories', 'growth', 'rating', 'dividends', 'calendar', 'positions', 'activity', 'quality', 'dip', 'defunds', 'reports']);
  expect(mapPages(buildTree({ fidelity: [], k401: true }), { taxYears: true })).toEqual([{ page: 'summary', scopes: ['all', 'adp'] }, { page: 'activity', scopes: ['all', 'adp'] }]);
  expect(mapPages(buildTree({ fidelity: [] }), { taxYears: true })).toEqual([]);
});

test('every reference copy in today\'s order, greyed without data, each with the new page to compare it with', () => {
  const refs = mapReferences({ fidelity: true, adp: false, taxYears: false });
  expect(refs.map((r) => [r.tab, r.has, r.page, r.scope])).toEqual([
    ['summary', true, 'summary', 'fidelity'], ['positions', true, 'positions', 'fidelity'], ['activity', true, 'activity', 'fidelity'], ['reports', true, 'reports', 'fidelity'],
    ['taxes', false, 'taxes', 'fidelity'], ['adpSummary', false, 'summary', 'adp'], ['adpActivity', false, 'activity', 'adp'],
  ]);
});
