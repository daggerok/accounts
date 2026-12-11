/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Positions: Market cap has a list of sizes before its name, a pick writes the range into the filter. Every value here is made up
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
  pos('Demo', { marketCap: 300e9 }), pos('1111', { marketCap: 5e9 }), pos('2222')] };

test('Market cap: sizes in the list, a pick writes the range, a typed text unticks, a text type has no list', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { setPrefs, prefs } = await import('../app/prefs');
  const { EMPTY_CHOICE } = await import('../../shared/choice-filter');
  setPrefs({ tab: 'positions', search: '', filters: {}, types: {}, hidden: [] });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<Positions ds={DS} accounts={DS.accounts} />); });
  const holder = 'thead tr:first-child th[data-col="marketCap"] [data-choice-filter]';
  expect(document.querySelector(holder)).not.toBeNull();
  await act(async () => { document.querySelector<HTMLButtonElement>(`${holder} [data-choice-button]`)!.click(); });
  const entries = () => Array.from(document.querySelectorAll('[data-choice-list] [data-choice]'));
  expect(entries().map((e) => e.getAttribute('data-choice'))).toEqual(['Mega', 'Large', 'Mid', 'Small', 'Micro', EMPTY_CHOICE]);
  expect(entries()[5]!.textContent).toBe('--');
  const names = () => ['Demo DEMO', '1111 DEMO', '2222 DEMO'].filter((x) => (document.querySelector('[data-rows]')?.textContent ?? '').includes(x));
  const click = async (c: string) => { await act(async () => { document.querySelector<HTMLElement>(`[data-choice-list] [data-choice="${c}"] input`)!.click(); }); };
  await click('Mega');
  expect(prefs.get().filters.marketCap).toBe('200B+');
  expect(names()).toEqual(['Demo DEMO']);
  await click('Mid');
  expect(prefs.get().filters.marketCap).toBe('200B+, 2B..<10B');
  expect(names()).toEqual(['Demo DEMO', '1111 DEMO']);
  await click(EMPTY_CHOICE);
  expect(prefs.get().filters.marketCap).toBe('200B+, 2B..<10B, ?');
  expect(names().length).toBe(3);
  await act(async () => { setPrefs({ filters: { marketCap: '>1B' } }); });
  expect(entries().some((e) => e.getAttribute('aria-selected') === 'true')).toBe(false);
  await act(async () => { setPrefs({ types: { marketCap: 'string' } }); });
  expect(document.querySelector(holder)).toBeNull();
  await act(async () => { root.unmount(); });
  setPrefs({ filters: {}, types: {}, tab: 'summary' });
});
