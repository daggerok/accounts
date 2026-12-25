/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { REALIZED_STORE } from '../../shared/fixtures/realized-store';
import { closedAccounts } from './closed-page';
import { PAGES, pageFacts, shownPages } from './pages';

test('accounts with a closed position, taxable and sheltered alike; no store, none', () => {
  expect(Array.from(closedAccounts(REALIZED_STORE)).sort()).toEqual(['X00001111', 'X00002222']);
  expect(closedAccounts(null).size).toBe(0);
  expect(closedAccounts({ ...REALIZED_STORE, years: { '2026': { X00001111: { ...REALIZED_STORE.years['2026']!.X00001111!, positions: [] } } } }).size).toBe(0);
});

test('the tab stands only where a shown Fidelity account has closed positions, sheltered ones too', () => {
  const closed = closedAccounts(REALIZED_STORE);
  const tabs = (...ids: string[]) => shownPages(pageFacts(ids.map((id) => ({ id: `fidelity:${id}`, shelter: id === 'X00002222' ? ('free' as const) : null })), closed), { taxYears: false });
  expect(tabs('X00002222')).toContain('closed');
  expect(tabs('X00001111')).toContain('closed');
  expect(tabs('X00009999')).not.toContain('closed');
  expect(shownPages(pageFacts([{ id: 'fidelity:X00001111', shelter: null }]), { taxYears: false })).not.toContain('closed'); // nothing read yet
});

test('the order of the tabs: Closed before Interest, Watchlists after Taxes', () => {
  expect(PAGES).toEqual(['summary', 'metrics', 'categories', 'growth', 'rating', 'dividends', 'calendar', 'taxes', 'positions', 'closed', 'activity', 'quality', 'dip', 'defunds', 'reports', 'salary']);
});
