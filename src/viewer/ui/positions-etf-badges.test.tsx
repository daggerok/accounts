/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The ETF strategy columns and the quick filter chips of Positions. Every value here is made up
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset, Position } from '../../shared/model';
import { PROFILE_FILE } from '../../shared/fixtures/etf-profile.test.fixture';

beforeAll(async () => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const { RANGES } = await import('../app/price-ranges');
  RANGES.store.set({ bySource: { stocks: {}, etfs: {} }, loadedAt: Date.now(), failed: [], brands: [], asked: ['DEMO', '1111', 'DEMO3'] });
});
afterAll(() => GlobalRegistrator.unregister());

const acct: Account = { number: 'T0000001', name: 'Demo', group: 'G', balance: 1000, asOf: '' };
const pos = (symbol: string, lastPrice: number): Position => ({ account: 'T0000001', kind: 'position', symbol, description: `${symbol} FUND`, quantity: 1, lastPrice, currentValue: lastPrice, fields: {} });
const DS: Dataset = { version: 1, builtAt: '2026-11-25T15:00:00Z', asOf: null, warnings: [], accounts: [acct], positions: [pos('DEMO', 30), pos('1111', 70), pos('DEMO3', 120)] };
const KEYS = ['etf:strategy', 'etf:benchmark', 'etf:weighting', 'etf:tax', 'etf:role'];
const click = async (el: Element | null) => { const { act } = await import('react'); await act(async () => { (el as HTMLElement).click(); }); };
const q = (selector: string) => document.querySelector<HTMLElement>(selector);
const shown = () => ['DEMO FUND', '1111 FUND', 'DEMO3 FUND'].filter((x) => (q('[data-rows]')?.textContent ?? '').includes(x));

async function draw(profile: boolean) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { CRITERIA, profileOf } = await import('../app/criteria-feed');
  const { Positions } = await import('./Positions');
  CRITERIA.store.set({ loadedAt: Date.now(), asked: ['DEMO', '1111', 'DEMO3'], failed: [], stocks: null, etfs: null, profile: profile ? profileOf(PROFILE_FILE, ['DEMO', '1111', 'DEMO3']) : null });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<Positions ds={DS} accounts={DS.accounts} />); });
  return async () => { await act(async () => { root.unmount(); }); };
}

test('the five columns start hidden; shown, they draw the badges and offer the names of the file', async () => {
  const { setPrefs, prefs } = await import('../app/prefs');
  setPrefs({ tab: 'positions', search: '', filters: {}, types: {}, hidden: [], buySeen: [] });
  let done = await draw(true);
  expect(KEYS.filter((k) => prefs.get().hidden.indexOf(k) >= 0)).toEqual(KEYS);
  await done();
  setPrefs({ hidden: [] });
  done = await draw(true);
  await click(q('thead tr:first-child th[data-col="etf:strategy"] [data-choice-button]'));
  const entries = Array.from(document.querySelectorAll('[data-choice-list] [data-choice]'));
  expect(entries.map((e) => e.getAttribute('data-choice'))).toEqual(['LOW_VOLATILITY', 'CURRENCY_HEDGED']);
  expect(entries[0]!.textContent).toBe('Low volatility');
  expect(q('[data-rows] [data-badge="EQUAL_WEIGHTED"][data-draft]')!.textContent).toBe('Equal-weighted ?');
  expect(q('[data-rows] [data-badge="SCHEDULE_K1"]')!.className).toContain('loss');
  await click(q('[data-choice-list] [data-choice="CURRENCY_HEDGED"] input'));
  expect(prefs.get().filters['etf:strategy']).toBe('CURRENCY_HEDGED');
  expect(shown()).toEqual(['DEMO FUND', '1111 FUND']);
  await done();
  setPrefs({ filters: {} });
});

test('the nine chips write the column filters, show their columns and switch off what has nothing to read', async () => {
  const { setPrefs, prefs } = await import('../app/prefs');
  setPrefs({ tab: 'positions', search: '', filters: {}, types: {}, hidden: KEYS.slice(), buySeen: KEYS.slice() });
  let done = await draw(true);
  const chip = (id: string) => q(`[data-filter-chips] [data-chip="${id}"]`)!;
  expect(Array.from(document.querySelectorAll('[data-filter-chips] [data-chip]')).map((e) => e.getAttribute('data-chip'))).toEqual(
    ['no-k1', 'beats-core', 'drip-price', 'options-liquid', 'equal-weighted', 'currency-hedged', 'international', 'metals-miners', 'options-income']);
  await click(chip('currency-hedged'));
  expect(chip('currency-hedged').getAttribute('aria-pressed')).toBe('true');
  expect(shown()).toEqual(['DEMO FUND', '1111 FUND']);
  expect(prefs.get().hidden).not.toContain('etf:strategy');
  await click(chip('equal-weighted'));
  expect(shown()).toEqual(['DEMO FUND']);
  expect(chip('options-liquid').getAttribute('aria-disabled')).toBe('true');
  const before = prefs.get().filters;
  await click(chip('options-liquid'));
  expect(prefs.get().filters).toEqual(before);
  expect(chip('beats-core').getAttribute('aria-disabled')).toBe('true');
  await done();
  setPrefs({ filters: {} });
  // no badge file: the chips stay, those that read it are off, the price chip works
  done = await draw(false);
  expect(chip('currency-hedged').getAttribute('aria-disabled')).toBe('true');
  expect(chip('currency-hedged').getAttribute('title')).toContain('Switched off');
  await click(chip('drip-price'));
  expect(prefs.get().filters.lastPrice).toBe('<50');
  expect(shown()).toEqual(['DEMO FUND']);
  expect(q('[data-rows] [data-price-mark="strong"]')!.textContent).toBe('$30.00');
  await done();
  setPrefs({ filters: {}, hidden: [], buySeen: [], tab: 'summary' });
});
