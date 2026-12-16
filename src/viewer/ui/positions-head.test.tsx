/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The head card of Positions (owner 2026-12-16): the title, the count text, Funds and Stocks on its right, which choose
// what the table lists; Clear Filters leaves the pills alone. Every name and number is made up
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Dataset, Position } from '../../shared/model';

beforeAll(async () => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const { RANGES } = await import('../app/price-ranges');
  RANGES.store.set({ bySource: { stocks: {}, etfs: {} }, loadedAt: Date.now(), failed: [], brands: [], asked: ['STKA', 'STKB', 'FNDA', 'FNDB'] });
});
afterAll(() => GlobalRegistrator.unregister());

const pos = (symbol: string, securityType: string, currentValue: number): Position => ({ account: 'T0000001', kind: 'position', symbol, description: `${symbol} DEMO`, quantity: 1, currentValue, securityType, fields: {} });
const CASH: Position = { account: 'T0000001', kind: 'core', symbol: 'CASHX', description: 'CASH DEMO', quantity: 1, currentValue: 40, fields: {} };
const ACCOUNTS = [{ number: 'T0000001', name: 'Demo 1', group: 'G', balance: 400, asOf: '' }];
const dataset = (positions: Position[]): Dataset => ({ version: 1, builtAt: '2026-11-25T15:00:00Z', asOf: null, warnings: [], accounts: ACCOUNTS, positions });
const FULL = dataset([pos('STKA', 'Equity', 100), pos('STKB', 'Equity', 50), pos('FNDA', 'Exchange Traded', 200), pos('FNDB', 'Mutual Fund', 10), CASH]);
const NO_FUNDS = dataset([pos('STKA', 'Equity', 100), pos('STKB', 'Equity', 50), CASH]);
const RESET = { merge: false, search: '', filters: {}, positionsOf: 'all' as const, screenTree: null, sort: { key: 'symbol', dir: 1 as const } };

test('Positions starts with a head card whose Funds and Stocks choose the rows; Clear Filters leaves them alone', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { prefs, setPrefs } = await import('../app/prefs');
  setPrefs(RESET);
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const draw = async (ds: Dataset) => { await act(async () => { root.render(<Positions ds={ds} accounts={ds.accounts} />); }); };
  await draw(FULL);
  const names = () => Array.from(document.querySelectorAll('tbody tr')).map((r) => r.querySelector('td')?.textContent ?? '').filter((s) => /^(CASHX|FNDA|FNDB|STKA|STKB)/.test(s)).map((s) => s.slice(0, 5).replace(/DEMO$/, '')).map((s) => (s === 'CASHX' ? s : s.slice(0, 4))).sort();
  const pills = () => Array.from(document.querySelectorAll<HTMLButtonElement>('[data-card="positions-head"] [data-pair="kind"] button')).map((b) => `${b.textContent}:${b.getAttribute('aria-pressed')}`);
  const click = async (label: string) => { await act(async () => { Array.from(document.querySelectorAll<HTMLButtonElement>('[data-card="positions-head"] [data-pair="kind"] button')).find((b) => b.textContent === label)!.click(); }); };
  const count = () => document.querySelector('[data-positions-count]')!.textContent;

  // both on
  expect(document.querySelector('[data-card="positions-head"] h2')!.textContent).toBe('Positions');
  expect(count()).toBe('4 securities: 2 funds, 2 stocks');
  expect(pills()).toEqual(['Funds:true', 'Stocks:true']);
  const head = document.querySelector('[data-card="positions-head"]')!;
  const box = document.querySelector('[data-positions-box]')!;
  expect(head.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(names()).toEqual(['CASHX', 'FNDA', 'FNDB', 'STKA', 'STKB']);
  expect(document.querySelector('[data-clear-filters]')).toBeNull();

  // Funds off: stocks only, no cash, a found line, the Symbol filter counts, the head text stays
  await click('Funds');
  expect(prefs.get().positionsOf).toBe('stock');
  expect(names()).toEqual(['STKA', 'STKB']);
  const firsts = Array.from(document.querySelectorAll('tbody tr')).map((r) => r.querySelector('td')?.textContent ?? '');
  expect(firsts.some((s) => s.startsWith('Found: 2'))).toBe(true);
  expect(document.querySelector('[data-positions-head]')!.textContent).toContain('2/5');
  expect(count()).toBe('4 securities: 2 funds, 2 stocks');
  expect(document.querySelector('[data-clear-filters]')).toBeNull();

  // Stocks off too: every security is back
  await click('Stocks');
  expect(prefs.get().positionsOf).toBe('none');
  expect(names()).toEqual(['CASHX', 'FNDA', 'FNDB', 'STKA', 'STKB']);
  expect(Array.from(document.querySelectorAll('tbody tr')).some((r) => (r.querySelector('td')?.textContent ?? '').startsWith('Found'))).toBe(false);

  // Clear Filters clears the search and leaves the pills
  await act(async () => { setPrefs({ positionsOf: 'stock', search: 'STKA' }); });
  expect(names()).toEqual(['STKA']);
  expect(document.querySelector('[data-clear-filters]')).not.toBeNull();
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-clear-filters]')!.click(); });
  expect(prefs.get().search).toBe('');
  expect(prefs.get().positionsOf).toBe('stock');
  expect(names()).toEqual(['STKA', 'STKB']);
  expect(pills()).toEqual(['Funds:false', 'Stocks:true']);

  // an empty kind keeps the controls
  await act(async () => { setPrefs({ positionsOf: 'fund' }); });
  await draw(NO_FUNDS);
  expect(document.querySelector('[data-no-match]')!.textContent).toBe('The shown accounts hold no funds');
  expect(document.querySelector('[data-card="positions-head"]')).not.toBeNull();
  expect(pills()).toEqual(['Funds:true', 'Stocks:false']);
  expect(count()).toBe('2 securities: 0 funds, 2 stocks');
  await act(async () => { setPrefs({ search: 'zzz' }); });
  expect(document.querySelector('[data-no-match]')!.textContent).toBe('No rows match the filters');

  setPrefs(RESET);
  await act(async () => root.unmount());
});

test('an applied tree and the head card: Stocks only lists no fund the tree matches; Clear Filters takes the tree, keeps the head choice', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { prefs, setPrefs } = await import('../app/prefs');
  const { columnRule } = await import('../app/screen-predicates');
  const tree = { id: 'n0', kind: 'group' as const, combinator: 'OR' as const, children: [columnRule('n1', 'currentValue', '>150'), columnRule('n2', 'currentValue', '<60')] };
  setPrefs({ ...RESET, positionsOf: 'stock', screenTree: tree });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<Positions ds={FULL} accounts={FULL.accounts} />); });
  const names = () => Array.from(document.querySelectorAll('tbody tr')).map((r) => r.querySelector('td')?.textContent ?? '').filter((s) => /^(CASHX|FNDA|FNDB|STKA|STKB)/.test(s)).map((s) => (s.startsWith('CASHX') ? 'CASHX' : s.slice(0, 4))).sort();
  // the tree matches FNDA, STKB and FNDB; with Stocks only just STKB
  expect(names()).toEqual(['STKB']);
  await act(async () => { setPrefs({ positionsOf: 'all' }); });
  expect(names()).toEqual(['FNDA', 'FNDB', 'STKB']);
  await act(async () => { setPrefs({ positionsOf: 'stock' }); });
  const clear = document.querySelector<HTMLButtonElement>('[data-clear-filters]')!;
  expect(clear.title).toBe('Clear all 2 filters');
  await act(async () => { clear.click(); });
  expect(prefs.get().screenTree).toBeNull();
  expect(prefs.get().positionsOf).toBe('stock');
  expect(names()).toEqual(['STKA', 'STKB']);
  setPrefs(RESET);
  await act(async () => root.unmount());
});
