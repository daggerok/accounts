/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Account } from '../../shared/model';
import type { RealizedStore } from '../../shared/realized';
import { REALIZED_STORE } from '../../shared/fixtures/realized-store';
import { closedAccounts, closedYears } from './closed-page';
import { PAGES, pageFacts, shownPages } from './pages';

const acc = (number: string): Account => ({ number, name: `Demo ${number.slice(-4)}`, group: 'G', balance: 0, asOf: '' });
const other: RealizedStore = { ...REALIZED_STORE, years: { ...REALIZED_STORE.years, '2025': { X00002222: { ...REALIZED_STORE.years['2026']!.X00002222!, positions: [] }, X00001111: REALIZED_STORE.years['2026']!.X00001111! } } };

test('accounts with a closed position, taxable and sheltered alike; no store, none', () => {
  expect(Array.from(closedAccounts(REALIZED_STORE)).sort()).toEqual(['X00001111', 'X00002222']);
  expect(closedAccounts(null).size).toBe(0);
  expect(closedAccounts({ ...REALIZED_STORE, years: { '2026': { X00001111: { ...REALIZED_STORE.years['2026']!.X00001111!, positions: [] } } } }).size).toBe(0);
});

test('years of the shown accounts only, newest first', () => {
  expect(closedYears(other, [acc('X00001111'), acc('X00002222')])).toEqual(['2026', '2025']);
  expect(closedYears(other, [acc('X00002222')])).toEqual(['2026']); // the Roth has no position in 2025
  expect(closedYears(other, [acc('X00009999')])).toEqual([]);
  expect(closedYears(null, [acc('X00001111')])).toEqual([]);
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
  expect(PAGES).toEqual(['summary', 'positions', 'closed', 'activity', 'taxes', 'reports', 'salary']);
});
