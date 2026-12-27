/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Invested on Fidelity Summary: the value with its percent, the table of periods, the first fact of the Balance card, the
// card with its check and what is not counted. Made-up accounts and amounts only
import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { ReactNode } from 'react';
import { ROWS, SIDEBAR } from '../../shared/fixtures/grid';
import type { Account, Dataset } from '../../shared/model';
import type { PerfFlow } from '../../shared/performance';
import { buildDataset } from '../../shared/parse';
import type { Txn } from '../../shared/transactions';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // the full view opens at once: a cancelled animation of happy-dom rejects outside the test
  (Element.prototype as unknown as { animate?: unknown }).animate = undefined;
});
afterAll(() => GlobalRegistrator.unregister());
beforeEach(() => { document.body.innerHTML = '<div id="root"></div>'; });

async function draw(node: ReactNode) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(node));
  return { again: (n: ReactNode) => act(async () => root.render(n)), done: () => act(async () => root.unmount()) };
}
const all = (q: string) => Array.from(document.querySelectorAll(q));

test('the value: dollars, the percent in its colour, about, no brackets without a percent', async () => {
  const { InvestedValue } = await import('./InvestedValue');
  const cases: Array<[number | null, boolean, number | null, string, string | null]> = [
    [800, false, 7.5, '$800.00 (+7.50%)', 'gain'], [800, false, -12.5, '$800.00 (-12.50%)', 'loss'], [4400, true, 2.2727, '≈ $4,400.00 (+2.27%)', 'gain'],
    [-500, false, null, '-$500.00', null], [null, false, null, '--', null],
  ];
  const page = await draw(<>{cases.map(([amount, estimated, pct], i) => <p key={i}><InvestedValue amount={amount} estimated={estimated} pct={pct} /></p>)}</>);
  expect(all('#root p').map((p) => [p.textContent, p.querySelector('span span')?.className ?? null])).toEqual(cases.map((c) => [c[3], c[4]]));
  await page.done();
});

test('the table of periods: turned it has a narrow twin, else one that scrolls; an unknown value is --', async () => {
  const { SpanTable } = await import('./SpanTable');
  const spans = [{ k: 'MTD', name: 'MTD' }, { k: 'All', name: 'All' }];
  const rows = [{ k: 'a', name: 'Demo', values: [1, null] }, { k: 'b', name: 'Demo 2', values: [2, 3] }, { k: 'total', name: 'Total', total: true, values: [3, 3] }];
  const page = await draw(<SpanTable name="demo" spans={spans} rows={rows} turn />);
  expect(all('[data-demo] tbody tr').map((r) => Array.from(r.children).map((c) => c.textContent))).toEqual([['Demo', '$1.00', '--'], ['Demo 2', '$2.00', '$3.00'], ['Total', '$3.00', '$3.00']]);
  expect(all('[data-demo-narrow] tbody tr').map((r) => Array.from(r.children).map((c) => c.textContent))).toEqual([['MTD', '$1.00', '$2.00', '$3.00'], ['All', '--', '$3.00', '$3.00']]);
  await page.again(<SpanTable name="demo" spans={spans} rows={rows} />);
  expect([all('[data-demo]').length, all('[data-demo-narrow]').length]).toEqual([1, 0]);
  await page.done();
});

test('the Balance card: Invested first, with the percent of the shown accounts; -- until the transactions are read', async () => {
  const { act } = await import('react');
  const { Summary } = await import('./Summary');
  const { acceptTxns, transactions } = await import('../app/data');
  const { signedPct, usd } = await import('../app/format');
  const before = transactions.get();
  const ds = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: '2026-12-02T21:00:00.000Z' });
  const [a, b] = ds.accounts as [Account, Account];
  ds.history = { [a.number]: [{ date: '2026-01-02', value: 1000 }], [b.number]: [{ date: '2026-03-02', value: 5000 }] };
  const facts = () => all('[data-balance-head="fidelity"] [data-balance-facts] tr').map((r) => [r.children[0]!.textContent, r.children[1]!.textContent]);
  await act(async () => transactions.set(null));
  const page = await draw(<Summary ds={ds} accounts={ds.accounts} title="All" today="2026-12-02" />);
  expect(facts()[0]).toEqual(['Invested', '--']);
  expect(document.querySelector('[data-card="invested"] [data-empty="invested"]')!.textContent).toContain('Not enough data');
  await act(async () => acceptTxns({ version: 1, at: 't', synced: { [a.number]: '2026-12-01', [b.number]: '2026-12-01' }, rows: [] }));
  expect(facts().slice(0, 6).map((f) => f[0])).toEqual(['Invested', 'Total return', 'Total G/L', 'Cost basis', 'Growth', 'Dividends']);
  expect(facts().map((f) => f[0])).not.toContain('Cash (core)');
  const text = (put: number, now: number) => `${usd(put)} (${signedPct(((now - put) / put) * 100)})`;
  expect(facts()[0]![1]).toBe(text(6000, a.balance! + b.balance!));
  await page.again(<Summary ds={ds} accounts={[a]} title="A" today="2026-12-02" />);
  expect(facts()[0]![1]).toBe(text(1000, a.balance!));
  // one account needs no total under it
  expect(all('[data-invested] tbody tr').length).toBe(1);
  await page.done();
  await act(async () => transactions.set(before));
});

test('the card: a row per account and the total, the check, about, what is not counted; the full view lists every move', async () => {
  const { act } = await import('react');
  const { InvestedCard } = await import('./InvestedCard');
  const { moneyMoves, suspectRows } = await import('../app/invested');
  const txn = (account: string, date: string, cat: string, sub: string, mnemonic: string, net: number, more: Partial<Txn> = {}): Txn => ({ account, date, cat, sub, mnemonic, dir: '', symbol: '', qty: 0, net, desc: '', cancelled: false, ...more });
  const life = (deposits: number, withdrawals: number): PerfFlow => ({ start: '', end: '', begin: 0, endBalance: 0, deposits, withdrawals, dividends: 0, interest: 0, fees: 0, market: 0, gain: 0 });
  const accounts = [{ number: 'A', name: 'Demo A', group: '', type: '', balance: 860 }, { number: 'B', name: 'Demo B', group: '', type: '', balance: 5300 }] as Account[];
  const ds = { version: 1, builtAt: 't', accounts, positions: [], warnings: [], asOf: null,
    history: { A: [{ date: '2026-01-02', value: 1000 }, { date: '2026-03-02', value: 1050 }, { date: '2026-04-01', value: 860 }], B: [{ date: '2026-03-02', value: 5000 }, { date: '2026-04-01', value: 5300 }] },
    performance: { asOf: 't', accounts: { A: { LIFE: life(1000, 200) }, B: { LIFE: life(5250, 0) } } } } as unknown as Dataset;
  const rows = [txn('A', '2026-03-20', 'X1', 'OC', 'TFR', -200), txn('B', '2026-03-20', 'X1', 'OC', 'TFR', 200), txn('B', '2026-03-25', 'X2', 'DP', 'ETF', 50)];
  const wire = txn('A', '2026-03-22', 'X9', 'OC', 'JNL', -50, { desc: 'JOURNALED WIRE OUT (Cash)' });
  const card = (list: Txn[]) => <InvestedCard ds={ds} accounts={accounts} moves={moneyMoves(ds.history, ['A', 'B'], list)} suspects={suspectRows(ds.history, ['A', 'B'], list)} read today="2026-04-01" />;
  const lastCells = () => all('[data-invested] tbody tr').map((r) => [r.firstElementChild!.textContent, r.lastElementChild!.textContent]);
  const page = await draw(card(rows));
  expect(lastCells()).toEqual([['Demo A', '$800.00'], ['Demo B', '$5,250.00'], ['Total', '$6,050.00']]);
  expect(all('[data-check="ok"]').length).toBe(1);
  expect(document.querySelector('[data-invested-not-counted]')).toBeNull();
  // an unknown kind changes no sum and is said; shares by the balance of their day (1050 - 1000 = 50) are about
  await page.again(card(rows.concat(wire, txn('A', '2026-03-02', 'ZZ', 'BY', 'TFR', 0, { qty: 3, symbol: 'DEMO' }))));
  expect(lastCells()).toEqual([['Demo A', '≈ $850.00'], ['Demo B', '$5,250.00'], ['Total', '≈ $6,100.00']]);
  expect(document.querySelector('[data-invested-not-counted]')!.textContent).toContain('Rows not counted: 1');
  expect(document.querySelector('[data-check="fail"]')!.textContent).toContain('differs from');
  await act(async () => document.querySelector<HTMLButtonElement>('[data-card="invested"] [data-expand]')!.click());
  const cells = (q: string) => all(q).map((r) => Array.from(r.children).map((c) => c.textContent));
  expect(cells('[data-invested-accounts] tbody tr')).toEqual([
    ['Demo A', '≈ $850.00 (+1.18%)', '$860.00', '$800.00', '+$50.00'], ['Demo B', '$5,250.00 (+0.95%)', '$5,300.00', '$5,250.00', '$0.00'], ['Total', '≈ $6,100.00 (+0.98%)', '$6,160.00', '$6,050.00', '+$50.00'],
  ]);
  const moves = cells('[data-money-moves] tbody tr');
  expect(moves.length).toBe(7);
  expect(moves[1]!.slice(1)).toEqual(['Demo A', 'Not counted', '', '', '', '--', 'JOURNALED WIRE OUT (Cash)']);
  expect(document.querySelector('[data-money-moves] [title^="Fidelity gives"]')!.getAttribute('title')).toBe('Fidelity gives: -$50.00, shares 0, code X9 OC JNL');
  expect(moves.filter((m) => m[2] === 'Shares moved')[0]!.slice(3, 7)).toEqual(['DEMO', '', '', '≈ +$50.00']);
  // with a close of the transfer day the same shares are counted exactly, with their number and price
  const priced = rows.concat(txn('A', '2026-03-02', 'ZZ', 'BY', 'TFR', 0, { qty: 3, symbol: 'DEMO' }));
  await page.again(<InvestedCard ds={ds} accounts={accounts} moves={moneyMoves(ds.history, ['A', 'B'], priced, () => 20)} suspects={[]} read today="2026-04-01" />);
  expect(cells('[data-money-moves] tbody tr').filter((m) => m[2] === 'Shares moved')[0]!.slice(3, 7)).toEqual(['DEMO', '3', '$20.00', '+$60.00']);
  expect(document.querySelector('[data-money-moves] [title^="Fidelity gives no dollars"]')).not.toBeNull();
  await page.done();
});
