/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Positions Frequency and Type keep their pick lists, also with a numeric type saved earlier. Every value here is made up
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset, Position } from '../../shared/model';

beforeAll(async () => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const { RANGES } = await import('../app/price-ranges');
  RANGES.store.set({ bySource: { stocks: {}, etfs: {} }, loadedAt: Date.now(), failed: [], brands: [], asked: ['Demo', '1111', '2222'] });
});
afterAll(() => GlobalRegistrator.unregister());

const acct = (number: string): Account => ({ number, name: 'Demo', group: 'G', balance: 1000, asOf: '' });
const pos = (symbol: string, extra: Partial<Position> = {}): Position => ({ account: 'T0000001', kind: 'position', symbol, description: `${symbol} DEMO`, quantity: 1, currentValue: 100, fields: {}, ...extra });
const DS: Dataset = { version: 1, builtAt: '2026-11-25T15:00:00Z', asOf: null, warnings: [], accounts: [acct('T0000001')], positions: [
  pos('Demo', { paymentFrequency: 'Monthly', fields: { meta_security_type: 'ETF' } }),
  pos('1111', { paymentFrequency: 'Quarterly', fields: { meta_security_type: 'Equity' } }),
  pos('2222', { paymentFrequency: 'Monthly', fields: { meta_security_type: 'ETF' } })] };

test('a saved currency type on Frequency and percent on Type: still FRQ and ABC with a pick list that filters', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { setPrefs, prefs } = await import('../app/prefs');
  setPrefs({ tab: 'positions', search: '', filters: {}, types: { paymentFrequency: 'currency', securityType: 'percent' }, hidden: [] });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<Positions ds={DS} accounts={DS.accounts} />); });
  const badge = (k: string) => document.querySelector(`[data-filter-row] th[data-col="${k}"] [data-type-badge]`)!.getAttribute('data-type-badge');
  const list = (k: string) => document.querySelector(`thead tr:first-child th[data-col="${k}"] [data-choice-filter]`);
  expect(badge('paymentFrequency')).toBe('frequency');
  expect(badge('securityType')).toBe('string');
  expect(list('paymentFrequency')).not.toBeNull();
  expect(list('securityType')).not.toBeNull();
  // open the Type list: every value, pick one, only its rows stay
  await act(async () => { list('securityType')!.querySelector<HTMLButtonElement>('[data-choice-button]')!.click(); });
  expect(Array.from(document.querySelectorAll('[data-choice-list] [data-choice]')).map((e) => e.getAttribute('data-choice'))).toEqual(['Equity', 'ETF']);
  await act(async () => { document.querySelector<HTMLElement>('[data-choice-list] [data-choice="ETF"] input')!.click(); });
  expect(prefs.get().filters.securityType).toBe('="ETF"');
  const shown = () => ['Demo DEMO', '1111 DEMO', '2222 DEMO'].filter((x) => (document.querySelector('[data-rows]')?.textContent ?? '').includes(x));
  expect(shown()).toEqual(['Demo DEMO', '2222 DEMO']);
  await act(async () => { root.unmount(); });
  setPrefs({ filters: {}, types: {}, tab: 'summary' });
});

test('Sector: the empty cells are the last entry, "--"; it filters exactly the empty rows, and with a word it is OR', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { setPrefs, prefs } = await import('../app/prefs');
  const ds: Dataset = { ...DS, positions: [pos('Demo', { sector: 'Energy' }), pos('1111'), pos('2222', { sector: 'Energy' }), pos('3333', { sector: 'Utilities' })] };
  setPrefs({ tab: 'positions', search: '', filters: {}, types: { sector: 'currency' }, hidden: [] });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<Positions ds={ds} accounts={ds.accounts} />); });
  const names = () => ['Demo DEMO', '1111 DEMO', '2222 DEMO', '3333 DEMO'].filter((x) => (document.querySelector('[data-rows]')?.textContent ?? '').includes(x));
  expect(names().length).toBe(4);
  await act(async () => { document.querySelector<HTMLButtonElement>('thead tr:first-child th[data-col="sector"] [data-choice-button]')!.click(); });
  const entries = () => Array.from(document.querySelectorAll('[data-choice-list] label')).map((e) => e.textContent);
  expect(entries()).toEqual(['Energy', 'Utilities', '--']);
  await act(async () => { document.querySelector<HTMLElement>('[data-choice-list] label:last-of-type input')!.click(); });
  expect(prefs.get().filters.sector).toBe('?');
  expect(names()).toEqual(['1111 DEMO']);
  await act(async () => { document.querySelector<HTMLElement>('[data-choice-list] [data-choice="Utilities"] input')!.click(); });
  expect(prefs.get().filters.sector).toBe('?, ="Utilities"');
  expect(names()).toEqual(['1111 DEMO', '3333 DEMO']);
  await act(async () => { root.unmount(); });
  setPrefs({ filters: {}, types: {}, tab: 'summary' });
});
