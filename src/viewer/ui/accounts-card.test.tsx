/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Summary Accounts card as a table (owner 2026-12-08): Account Value Daily Total β, every account with both gains,
// the Grand total of the shown accounts at the bottom; one account alone: no total line. The Balance card carries Total
// G/L under Today. Made-up data only
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { ROWS, SIDEBAR } from '../../shared/fixtures/grid';
import { buildDataset } from '../../shared/parse';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('the Accounts table: two accounts, then their Total; Daily and Total on every line; Total G/L on the Balance card', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Summary } = await import('./Summary');
  const { totalsOf } = await import('../app/derive');
  const { maskAccount, usd } = await import('../app/format');
  const ds = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: '2026-12-02T21:00:00.000Z' });
  expect(ds.accounts.length).toBe(2);
  ds.betas = { AAAA: { beta: 1.5, source: 'stock5y', asOf: 't' }, BBBB: { beta: 1, source: 'etf3y', asOf: 't' } };
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const draw = (accounts: typeof ds.accounts) => act(async () => root.render(<Summary ds={ds} accounts={accounts} title="All" today="2026-12-02" />));
  const rows = () => Array.from(document.querySelectorAll('[data-card="accounts"] [data-account-row]'));
  await draw(ds.accounts);
  // no column head row (owner 2026-12-09: "remove it, not needed, overwhelming"): the sort pills name the columns
  expect(document.querySelector('[data-accounts-head]')).toBeNull();
  expect(rows().map((r) => r.getAttribute('data-account-row'))).toEqual(['account', 'account', 'total']);
  const total = rows()[2]!;
  const sums = totalsOf(ds.accounts);
  expect(total.querySelector('[data-account-name]')!.textContent).toBe('Total 2 accounts');
  expect(total.textContent).toContain(usd(sums.balance));
  // an account: its name and the masked number after it (owner 2026-12-08: "Demo ROTH IRA ***2222")
  expect(Array.from(rows()[0]!.querySelectorAll('[data-account-name] > span > span')).map((x) => x.textContent)).toEqual([ds.accounts[0]!.name, maskAccount(ds.accounts[0]!.number)]);
  // a long name ends in … and the number stays whole
  expect(rows()[0]!.querySelector('[data-account-name] .truncate')!.textContent).toBe(ds.accounts[0]!.name);
  rows().forEach((r) => {
    expect(r.querySelector('[data-gl="day"]')!.textContent).toContain('Daily');
    expect(r.querySelector('[data-gl="total"]')!.textContent).toContain('Total');
  });
  // the Balance card: Total G/L in the facts on the right, right under Total return, with the sums' dollars
  const lines = Array.from(document.querySelectorAll('[data-card="balance"] tr')).map((tr) => tr.textContent ?? '');
  const ret = lines.findIndex((l) => l.startsWith('Total return'));
  expect(lines[ret + 1]).toContain('Total G/L');
  expect(lines[ret + 1]).toContain(usd(Math.abs(sums.totalGl)));
  expect(lines.some((l) => l.endsWith('Total G/L'))).toBe(false);
  // every line has its beta, the grand total too: over all the shown positions, a button to the breakdown like an account's
  expect(rows().map((r) => !!r.querySelector('[data-beta-cell] [data-beta-button]'))).toEqual([true, true, true]);
  // made-up: one account holds cash 25.50 at 0 and AAAA 1000 at 1.5 (its beta 1500 / 1025.50 = 1.46), the other BBBB 800
  // at 1; the grand total weighs each account's beta by its value: (1525.50 x 1.46 + 800 x 1) / 2325.50 = 1.30
  expect(total.querySelector('[data-beta-cell]')!.textContent).toContain('1.30');
  expect(rows()[0]!.querySelector('[data-beta-cell]')!.textContent).toContain('1.46');
  await draw(ds.accounts.slice(0, 1));
  expect(rows().map((r) => r.getAttribute('data-account-row'))).toEqual(['account']);
  await act(async () => root.unmount());
});
