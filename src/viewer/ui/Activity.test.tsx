/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Activity table in its default order: plain rows with no header lines; pending ones are muted, the newest paid day
// is bold on a tint. Every name and number here is made up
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

test('no header lines: only rows; pending are muted with the bar, the newest paid day is bold on a tint, older days plain', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Activity } = await import('./Activity');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<Activity ds={ds} accounts={[A]} store={store} today="2026-12-14" />); });
  const rows = Array.from(document.querySelectorAll('[data-activity-table] tbody tr'));
  expect(rows.map((r) => (r.getAttribute('data-pending') ? 'pending' : 'paid'))).toEqual(['pending', 'pending', 'paid', 'paid', 'paid']);
  expect(rows.some((r) => r.getAttribute('data-group'))).toBe(false);
  expect(rows[0]!.className).toContain('text-muted');
  expect(rows[0]!.className).not.toContain('font-semibold');
  expect(rows[0]!.className).not.toContain('bg-amber');
  expect(rows[2]!.className).toContain('font-semibold');
  expect(rows[2]!.className).toContain('var(--brand)');
  expect(rows[3]!.className).not.toContain('var(--brand)');
  expect(rows[3]!.className).not.toContain('font-semibold');
  // the symbol cell as on Positions: the ticker on its own line, the name under it in a scrolling cell
  const sym = rows[2]!.querySelector('td')!;
  expect(sym.children[0]!.className).toContain('font-semibold');
  expect(sym.children[1]!.className).toContain('cell-scroll');
  expect(sym.children[1]!.className).toContain('max-w-[150px]');
  expect(document.querySelector('[data-activity-pending]')!.textContent).toContain('$1.33');
  await act(async () => { root.unmount(); });
});
