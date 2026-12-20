/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Watchlist table is the typed table of the other pages: a filter box under every name, a click on a name sorts
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
const roots: Array<{ unmount: () => void }> = [];
afterAll(async () => {
  const { act } = await import('react');
  await act(async () => { roots.forEach((r) => r.unmount()); });
  GlobalRegistrator.unregister();
});

test('filter boxes under the names, a filter narrows the rows, a click on a name sorts', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { WatchlistTable } = await import('./WatchlistTable');
  const mk = (symbol: string, name: string, kind: 'etf' | 'stock', marketCap: number) => ({ row: { symbol, name, kind, marketCap, marketCapText: `$${marketCap}B`, accounts: ['Demo'] }, tax: null });
  const rows = [mk('AAAA', 'Alpha Fund', 'etf', 300), mk('BBBB', 'Beta Corp', 'stock', 200), mk('CCCC', 'Gamma Corp', 'stock', 100)];
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => { root.render(<WatchlistTable rows={rows} />); });
  const symbols = () => Array.from(document.querySelectorAll('[data-watchlist] tbody tr')).map((tr) => tr.querySelector('td')!.textContent);
  expect(document.querySelectorAll('[data-watchlist] [data-filter]').length).toBe(6);
  expect(symbols()).toEqual(['AAAA', 'BBBB', 'CCCC']);
  await act(async () => { const el = document.querySelector('[data-filter="name"]') as HTMLInputElement; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, 'corp'); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
  expect(symbols()).toEqual(['BBBB', 'CCCC']);
});

test('Market cap sorts by the money inside the class words, the largest first on the first click', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { WatchlistTable } = await import('./WatchlistTable');
  const mk = (symbol: string, marketCap: number, marketCapText: string) => ({ row: { symbol, name: symbol, kind: 'stock' as const, marketCap, marketCapText, accounts: ['Demo'] }, tax: null });
  const rows = [mk('LRG', 65.55e9, 'Large cap ($65.55B)'), mk('MEG', 300e9, 'Mega cap ($300.00B)'), mk('MIC', 1.5e9, 'Micro cap ($1.50B)')];
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => { root.render(<WatchlistTable rows={rows} />); });
  const symbols = () => Array.from(document.querySelectorAll('[data-watchlist] tbody tr')).map((tr) => tr.querySelector('td')!.textContent);
  const click = async () => { await act(async () => { (document.querySelector('[data-sort="marketCap"]') as HTMLButtonElement).click(); }); };
  await click();
  expect(symbols()).toEqual(['MEG', 'LRG', 'MIC']);
  await click();
  expect(symbols()).toEqual(['MIC', 'LRG', 'MEG']);
});
