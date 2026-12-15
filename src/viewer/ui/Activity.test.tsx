/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Activity table in its default order: a Pending header over the pending lines, a Paid header with a day header per
// day under it; paid lines keep full contrast, pending ones are muted. Every name and number here is made up
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset } from '../../shared/model';
import type { Txn, TxnStore } from '../../shared/transactions';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const A: Account = { number: 'T1', name: 'Demo', group: 'Investment', type: 'Brokerage', asOf: '2026-12-14T00:00:00Z' };
const ds: Dataset = { version: 1, builtAt: '2026-12-14T00:00:00Z', asOf: null, accounts: [A], positions: [], warnings: [] };
const txn = (o: Partial<Txn>): Txn => ({ account: 'T1', date: '2026-12-14', mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'AAA', qty: 0, net: 0, desc: '', cancelled: false, ...o });
const paid = (symbol: string, net: number, date: string): Txn => txn({ symbol, net, date, desc: `DIVIDEND RECEIVED ${symbol} DEMO FUND (${symbol}) (Cash)` });
const pend = (symbol: string, usd: string): Txn => txn({ symbol, net: 0, mnemonic: 'FRN', sub: 'OC', desc: `DIV OF $${usd} PENDING REINVESTMENT as of 2026-12-14 ${symbol} DEMO FUND (${symbol}) (Cash)` });
const store: TxnStore = { version: 1, at: '2026-12-14T00:00:00Z', synced: {}, rows: [pend('PPP', '1.23'), pend('QQQ', '0.10'), paid('AAA', 2.5, '2026-12-14'), paid('BBB', 1, '2026-12-11'), paid('CCC', 3, '2026-12-11')] };

test('headers: Pending over its lines, Paid over its days; pending lines are muted and carry the bar, paid ones are plain', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Activity } = await import('./Activity');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<Activity ds={ds} accounts={[A]} store={store} today="2026-12-14" />); });
  const rows = Array.from(document.querySelectorAll('[data-activity-table] tbody tr'));
  const shape = rows.map((r) => (r.getAttribute('data-group') ? `group:${r.getAttribute('data-group')}` : r.getAttribute('data-pending') ? 'pending' : 'paid'));
  expect(shape).toEqual(['group:pending', 'pending', 'pending', 'group:paid', 'group:day', 'paid', 'group:day', 'paid', 'paid']);
  expect(rows[0]!.textContent).toContain('2 payments');
  expect(rows[0]!.textContent).toContain('$1.33');
  expect(rows[3]!.textContent).toContain('3 payments');
  expect(rows[3]!.textContent).toContain('$6.50');
  const pending = rows[1]!;
  expect(pending.className).toContain('text-muted');
  expect(pending.className).not.toContain('font-semibold');
  expect(pending.className).not.toContain('bg-amber');
  // today's paid line is bold under a day header that says Today; an older day is plain
  expect(rows[5]!.className).toContain('font-semibold');
  expect(rows[5]!.className).toContain('var(--brand)');
  expect(rows[7]!.className).not.toContain('var(--brand)');
  expect(rows[4]!.textContent).toContain('Today');
  expect(rows[7]!.className).not.toContain('font-semibold');
  expect(rows[6]!.textContent).not.toContain('Today');
  expect(document.querySelector('[data-activity-pending]')!.textContent).toContain('$1.33');
  await act(async () => { root.unmount(); });
});
