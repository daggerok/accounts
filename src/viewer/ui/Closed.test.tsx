/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Closed page draws the made-up store of shared/fixtures/realized-store.ts: the head card with the count and the period
// choice, the table of the closed positions of every shown account (a Roth too), its own saved period, the lots of a row
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account } from '../../shared/model';
import type { TaxSummary, TaxYtd } from '../../shared/tax-summary';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  // happy-dom has no `rows` on a table section; the rows motion of the ⤢ table (app/rows-motion-dom.ts) reads it
  if (!('rows' in HTMLTableSectionElement.prototype)) Object.defineProperty(HTMLTableSectionElement.prototype, 'rows', { get(this: HTMLElement) { return this.querySelectorAll('tr'); } });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
const roots: Array<{ unmount: () => void }> = [];
afterAll(async () => {
  // the cards listen to the stores: unmount them before the next test file sets a store without a window
  const { act } = await import('react');
  const { realized } = await import('../app/data');
  await act(async () => { roots.forEach((r) => r.unmount()); realized.set(null); });
  GlobalRegistrator.unregister();
});


const a1111: Account = { number: 'X00001111', name: 'Demo', group: 'Investment', type: 'Brokerage', asOf: '2026-12-01T00:00:00Z' };
const a2222: Account = { number: 'X00002222', name: 'Demo ROTH IRA', group: 'Retirement', type: 'ROTH IRA', asOf: '2026-12-01T00:00:00Z' };
const q = (sel: string) => document.querySelector<HTMLElement>(sel);

test('the page: head card with the count, the table of both accounts, a row opens its lots, the period is its own', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { REALIZED_STORE } = await import('../../shared/fixtures/realized-store');
  const { realized } = await import('../app/data');
  const { prefs, setPrefs } = await import('../app/prefs');
  const { Closed } = await import('./Closed');
  realized.set(REALIZED_STORE);
  setPrefs({ closedPeriod: 'year', closedYear: '', realizedPeriod: 'year' });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<Closed accounts={[a1111, a2222]} today="2026-12-19" />));
  expect(q('[data-closed-count]')?.textContent).toBe('Positions: 3');
  expect(q('[data-card="closed-head"]')?.textContent).toContain('Closed');
  const body = q('[data-realized-table]')!.textContent!;
  ['AAAA', 'BBBB', 'CCCC', 'Demo ROTH IRA'].forEach((x) => expect(body).toContain(x));
  expect(document.querySelectorAll('[data-realized-lot]').length).toBe(0);
  await act(async () => { q('[data-realized-row="AAAA"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(document.querySelectorAll('[data-realized-lot]').length).toBe(2);
  // Today: only what was sold on the day (the 18th, shown on the 19th: none); Month: the lots of December
  await act(async () => setPrefs({ closedPeriod: 'month' }));
  expect(q('[data-closed-count]')?.textContent).toBe('Positions: 2');
  expect(prefs.get().realizedPeriod).toBe('year'); // the card of Taxes keeps its own choice
  await act(async () => setPrefs({ closedPeriod: 'today' }));
  expect(q('[data-closed-count]')?.textContent).toBe('Positions: 0');
  expect(q('[data-empty="closed"]')?.textContent).toBe('Nothing sold today');
  await act(async () => setPrefs({ closedPeriod: 'year' }));
});
