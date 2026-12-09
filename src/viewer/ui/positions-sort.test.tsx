/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// A header click sorts the Positions rows and a column filter typed in the head narrows them. Every number is made up
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Dataset, Position } from '../../shared/model';

beforeAll(async () => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const { RANGES } = await import('../app/price-ranges');
  RANGES.store.set({ bySource: { stocks: {}, etfs: {} }, loadedAt: Date.now(), failed: [], brands: [], asked: ['AAA', 'BBB', 'CCC'] });
});
afterAll(() => GlobalRegistrator.unregister());

const pos = (symbol: string, currentValue: number): Position => ({ account: 'T0000001', kind: 'position', symbol, description: `${symbol} DEMO`, quantity: 1, currentValue, fields: {} });
const DS: Dataset = {
  version: 1, builtAt: '2026-11-25T15:00:00Z', asOf: null, warnings: [],
  accounts: [{ number: 'T0000001', name: 'Demo 1', group: 'G', balance: 600, asOf: '' }],
  positions: [pos('AAA', 300), pos('BBB', 100), pos('CCC', 200)],
};

test('a header click flips the order of the rows, a typed column filter leaves fewer rows', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { setPrefs } = await import('../app/prefs');
  setPrefs({ merge: false, search: '', filters: {}, sort: { key: 'symbol', dir: 1 } });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<Positions ds={DS} accounts={DS.accounts} />); });
  const order = () => Array.from(document.querySelectorAll('tbody tr')).map((r) => r.querySelector('td')?.textContent ?? '').filter((s) => /^(AAA|BBB|CCC)/.test(s)).map((s) => s.slice(0, 3));
  expect(order()).toEqual(['AAA', 'BBB', 'CCC']);
  const sort = () => document.querySelector<HTMLButtonElement>('[data-sort="currentValue"]')!;
  await act(async () => { sort().click(); });
  const first = order();
  await act(async () => { sort().click(); });
  const second = order();
  expect([first, second].map((o) => o.join())).toEqual(expect.arrayContaining(['BBB,CCC,AAA', 'AAA,CCC,BBB']));
  expect(first).not.toEqual(second);
  // the filter of a column: typed into the input under its name
  const input = document.querySelector<HTMLInputElement>('[data-filter="currentValue"]')!;
  expect(input).toBeTruthy();
  await act(async () => {
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
    set.call(input, '>150');
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  // the input applies after a pause or on Enter
  await act(async () => { input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
  expect(order().sort()).toEqual(['AAA', 'CCC']);
  await act(async () => { root.unmount(); });
  setPrefs({ search: '', filters: {}, sort: { key: 'symbol', dir: 1 } });
});
