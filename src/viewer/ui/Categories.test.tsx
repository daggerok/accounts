/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Categories page on made-up positions: the Allocation donut, the table with value over invested, the gain colours and
// the share bars, the Change pills (Sector, Security type) and the Export button
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset, Position } from '../../shared/model';
import { savedFile } from '../../shared/fixtures/saved-file';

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

const demo: Account = { number: 'X00001111', name: 'Demo', group: 'Investment', type: 'Brokerage', asOf: '2026-12-01T00:00:00Z' };
const pos = (symbol: string, extra: Partial<Position>): Position => ({ account: demo.number, kind: 'position', symbol, description: `Demo ${symbol}`, fields: {}, ...extra });
const ds = { version: 1, builtAt: 't', asOf: null, accounts: [demo], positions: [
  pos('AAAA', { sector: 'Technology', securityType: 'Equity', currentValue: 600, costBasisTotal: 400, estAnnualIncome: 24 }),
  pos('BBBB', { sector: 'Utilities', securityType: 'Equity', currentValue: 100, costBasisTotal: 150 }),
  pos('FFFF', { securityType: 'Exchange Traded', currentValue: 300 }),
] } as unknown as Dataset;
const q = (sel: string) => document.querySelector<HTMLElement>(sel);

test('the donut, the table rows with their gain colour, the cut pills and Export', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { prefs, setPrefs } = await import('../app/prefs');
  const { Categories } = await import('./Categories');
  setPrefs({ allocTab: {} });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<Categories ds={ds} accounts={[demo]} today="2026-12-20" />));
  expect(q('[data-card="categories-portfolio"] [data-donut]')).not.toBeNull();
  expect(q('[data-card="categories-portfolio"] h2')!.textContent).toBe('Allocation');
  expect(q('[data-card-row="categories"]')!.className).toContain('items-start'); // each card its own height
  const rows = Array.from(document.querySelectorAll('[data-categories-table] tbody tr'));
  expect(rows.map((r) => r.getAttribute('data-row-key'))).toEqual(['Technology', 'Funds', 'Utilities']);
  expect(rows[0]!.textContent).toContain('$600.00$400.00');
  expect(rows[0]!.querySelector('.gain')?.textContent).toBe('+$200.00 (+50.00%)');
  expect(rows[0]!.textContent).toContain('60.00%');
  expect(rows[1]!.textContent).toContain('--'); // the fund has no cost basis, so no gain
  expect(rows[0]!.textContent).toContain('$24.00100.00%'); // annual dividends and their share
  expect(rows[2]!.textContent).toEndWith('----'); // no estimate, never a 0
  expect(rows[2]!.querySelector('.loss')?.textContent).toBe('-$50.00 (-33.33%)');
  // Change: the Security type cut, remembered under the page's own id
  const pill = Array.from(document.querySelectorAll<HTMLElement>('[data-card="categories"] button')).find((b) => b.textContent === 'Security type')!;
  await act(async () => { pill.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(prefs.get().allocTab.categories).toBe('type');
  expect(Array.from(document.querySelectorAll('[data-categories-table] tbody tr')).map((r) => r.getAttribute('data-row-key'))).toEqual(['Equity', 'ETF']);
  expect(q('[data-categories-export]')).not.toBeNull();
  setPrefs({ allocTab: {} });
});

test('a click on a category opens its securities with the crumbs, Back and Export; Back returns to the list', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { prefs, setPrefs } = await import('../app/prefs');
  const { Categories } = await import('./Categories');
  setPrefs({ allocTab: {} });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<Categories ds={ds} accounts={[demo]} today="2026-12-20" />));
  await act(async () => { q('[data-row-key="Technology"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(q('[data-category-detail="Technology"] [data-donut]')).not.toBeNull();
  expect(q('[data-card="category-rows"]')!.textContent).toContain('Technology');
  expect(q('[data-card="category-rows"] h2')!.textContent).toBe('Technology');
  const rows = Array.from(document.querySelectorAll('[data-category-table] tbody tr'));
  expect(rows.map((r) => r.getAttribute('data-row-key'))).toEqual(['AAAA']);
  expect(rows[0]!.textContent).toContain('$600.00$400.00');
  expect(rows[0]!.textContent).toContain('100.00%');
  expect(rows[0]!.querySelector('.gain')?.textContent).toBe('+$200.00 (+50.00%)');
  expect(q('[data-categories-export]')).not.toBeNull();
  expect(prefs.get().allocTab['categories-open-sector']).toBe('Technology');
  // the arrow back stands on both cards
  expect(q('[data-card="category-donut"] [data-categories-back]')).not.toBeNull();
  expect(q('[data-card="category-rows"] [data-categories-back]')).not.toBeNull();
  await act(async () => { q('[data-categories-back]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(q('[data-categories-table]')).not.toBeNull();
  expect(q('[data-category-detail]')).toBeNull();
  // Funds opens too (the fund has no cost basis, so no gain); a saved category the cut no longer has shows the list
  await act(async () => { q('[data-row-key="Funds"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(q('[data-category-table] [data-row-key="FFFF"]')!.textContent).toContain('--');
  await act(async () => { setPrefs({ allocTab: { 'categories-open-sector': 'Gone' } }); });
  expect(q('[data-categories-table]')).not.toBeNull();
  setPrefs({ allocTab: {} });
});

test('the address: a click adds a step, Back returns, an address opens its category in either cut, an unknown one the list', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { prefs, setPrefs } = await import('../app/prefs');
  const { useRoute } = await import('./useRoute');
  const { useStore } = await import('./useStore');
  const { Categories } = await import('./Categories');
  setPrefs({ allocTab: {}, tab: 'categories', scope: ['all'] });
  history.replaceState(null, '', '/#categories/all/technology');
  function Page() {
    useRoute(useStore(prefs).tab, 'all');
    return <Categories ds={ds} accounts={[demo]} today="2026-12-20" />;
  }
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
  const click = (sel: string) => act(async () => { q(sel)!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  const walk = async (hash: string) => { await act(async () => { history.replaceState(null, '', `/${hash}`); window.dispatchEvent(new Event('popstate')); }); await wait(); };
  await act(async () => root.render(<Page />));
  await wait();
  expect(q('[data-category-detail="Technology"]')).not.toBeNull();
  expect(location.hash).toBe('#categories/all/technology');
  const steps = history.length;
  await click('[data-categories-back]');
  await wait();
  expect([location.hash, history.length]).toEqual(['#categories/all', steps + 1]);
  await click('[data-row-key="Funds"]');
  await wait();
  expect([location.hash, history.length]).toEqual(['#categories/all/funds', steps + 2]);
  await walk('#categories/all'); // Back
  expect(q('[data-categories-table]')).not.toBeNull();
  await walk('#categories/etf'); // the short form, a security type: the cut follows
  expect(q('[data-category-detail="ETF"]')).not.toBeNull();
  expect([location.hash, prefs.get().allocTab.categories]).toEqual(['#categories/all/etf', 'type']);
  await walk('#categories/all/nobody');
  expect(q('[data-categories-table]')).not.toBeNull();
  expect(location.hash).toBe('#categories/all');
  history.replaceState(null, '', '/');
  setPrefs({ allocTab: {} });
});

test('Export saves the rows on the screen: filtered and sorted, of the list and of an opened category', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { setPrefs } = await import('../app/prefs');
  const { Categories } = await import('./Categories');
  const more = { ...ds, positions: [...ds.positions, pos('CCCC', { sector: 'Technology', securityType: 'Equity', currentValue: 50, costBasisTotal: 50 })] } as Dataset;
  setPrefs({ allocTab: {}, tables: {} });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<Categories ds={more} accounts={[demo]} today="2026-12-20" />));
  const save = async () => (await savedFile(() => act(async () => { q('[data-categories-export]')!.click(); }))).trim().split('\n').slice(1).map((l) => l.split(',')[0]);
  expect(await save()).toEqual(['Technology', 'Funds', 'Utilities']);
  await act(async () => setPrefs({ tables: { categories: { sort: { key: 'name', dir: -1 }, filters: { name: '!funds' }, types: {} }, category: { sort: { key: 'symbol', dir: -1 }, filters: {}, types: {} } } }));
  expect(await save()).toEqual(['Utilities', 'Technology']);
  await act(async () => setPrefs({ allocTab: { 'categories-open-sector': 'Technology' } }));
  expect(await save()).toEqual(['CCCC', 'AAAA']);
  await act(async () => setPrefs({ allocTab: {}, tables: {} }));
});
