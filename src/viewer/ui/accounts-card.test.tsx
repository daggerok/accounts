/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Summary Accounts card like Fidelity desktop's My Trading (owner 2026-12-08): the shown accounts together on top,
// every line with its value, Day G/L and Total G/L; one account alone: no total line. Made-up data only
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { ROWS, SIDEBAR } from '../../shared/fixtures/grid';
import { buildDataset } from '../../shared/parse';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('the Accounts card: a total line over two accounts, Day G/L and Total G/L on every line', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Summary } = await import('./Summary');
  const { totalsOf } = await import('../app/derive');
  const { usd } = await import('../app/format');
  const ds = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: '2026-12-02T21:00:00.000Z' });
  expect(ds.accounts.length).toBe(2);
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const draw = (accounts: typeof ds.accounts) => act(async () => root.render(<Summary ds={ds} accounts={accounts} title="All" today="2026-12-02" />));
  const rows = () => Array.from(document.querySelectorAll('[data-card="accounts"] [data-account-row]'));
  await draw(ds.accounts);
  expect(rows().map((r) => r.getAttribute('data-account-row'))).toEqual(['total', 'account', 'account']);
  const total = rows()[0]!;
  expect(total.textContent).toContain('All');
  expect(total.textContent).toContain(usd(totalsOf(ds.accounts).balance));
  rows().forEach((r) => {
    expect(r.querySelector('[data-gl="day"]')!.textContent).toContain('Day G/L');
    expect(r.querySelector('[data-gl="total"]')!.textContent).toContain('Total G/L');
  });
  // the amounts stay in one column: every line keeps the beta cell, the total an empty one
  expect(rows().map((r) => !!r.querySelector('[data-beta-cell]'))).toEqual([true, true, true]);
  expect(total.querySelector('[data-beta-cell]')!.textContent).toBe('');
  await draw(ds.accounts.slice(0, 1));
  expect(rows().map((r) => r.getAttribute('data-account-row'))).toEqual(['account']);
  await act(async () => root.unmount());
});
