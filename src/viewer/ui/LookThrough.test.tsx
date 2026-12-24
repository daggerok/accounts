/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Defunds page on made-up funds and companies: the coverage lines, the shared tables, the fold of a company
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { holdingRow, lookThrough, type LookFund, type LookPosition } from '../app/look-through';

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

const sec = (Name: string, Ticker: string, Identifier: string, weight: number) => holdingRow({ Name, Ticker, Identifier }, weight, 'security');
const funds: Record<string, LookFund> = {
  FNDA: { symbol: 'FNDA', status: 'ok', asOf: '2026-12-14', rows: [sec('ALPHA DEMO INC', 'AAAA', '111111118', 50), sec('BETA DEMO', 'BBBB', '222222101', 30), sec('BETA DEMO', 'BBBC', '222222200', 10), holdingRow({ Name: 'Cash' }, 10, 'cash')] },
  FNDB: { symbol: 'FNDB', status: 'ok', asOf: '', rows: [sec('ALPHA CLASS A', 'AAAA', '', 40), sec('GAMMA', 'CCCC', '', 35)] },
  FNDC: { symbol: 'FNDC', status: 'no-brand', asOf: '', rows: [] },
};
const pos = (symbol: string, kind: LookPosition['kind'], value: number, cusip = ''): LookPosition => ({ symbol, name: symbol, cusip, value, kind });
const AAAA = pos('AAAA', 'stock', 1000, '111111118');
const main = () => lookThrough({ positions: [AAAA, pos('FNDA', 'fund', 2000), pos('FNDB', 'fund', 1000), pos('FNDC', 'fund', 500), pos('CASH', 'cash', 500)], funds, sectors: { AAAA: 'Technology' }, fundTickers: new Set() });
const q = (sel: string) => document.querySelector<HTMLElement>(sel);
const rows = (table: string) => Array.from(document.querySelectorAll(`[data-${table}] > tbody > tr[data-row-key]`));

async function draw(result: ReturnType<typeof main>, loading = false) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { LookThroughView } = await import('./LookThrough');
  roots.splice(0).forEach((r) => r.unmount());
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => { root.render(<LookThroughView result={result} loading={loading} />); });
}

test('the coverage, what is left and the joined rows are said over the funds; every fund has its status', async () => {
  await draw(main());
  expect(q('[data-look-coverage]')!.textContent).toBe('Looked through $2,550.00 of $3,500.00 held in funds (72.86%): 2 of 3 funds expanded');
  expect(q('[data-look-left]')!.textContent).toContain('$950.00 (19.00% of the portfolio)');
  expect(q('[data-look-joins]')!.textContent).toContain('Rows joined by ticker and name: 1.');
  expect(rows('look-funds-table').map((r) => r.lastElementChild!.textContent)).toEqual(['Expanded', 'Expanded', 'Not in the 29 brands']);
});

test('the companies: filters under every name, the marks, the largest first; a click folds the funds open', async () => {
  const { act } = await import('react');
  await draw(main());
  const list = rows('look-companies-table');
  expect(list.length).toBe(3);
  expect(document.querySelectorAll('[data-look-companies-table] [data-filter]').length).toBe(7);
  expect(Array.from(list[0]!.querySelectorAll('[data-look-mark]')).map((m) => m.textContent)).toEqual(['joined by ticker']);
  expect(Array.from(list[1]!.querySelectorAll('[data-look-mark]')).map((m) => m.textContent)).toEqual(['2 share classes']);
  expect(q('[data-look-companies-table] thead')!.textContent).toContain('Share of portfolio, at least');
  await act(async () => { (list[0] as HTMLElement).click(); });
  expect(rows('look-via').map((r) => Array.from(r.children).map((c) => c.textContent))).toEqual([['FNDA', '50.00%', '$1,000.00'], ['FNDB', '40.00%', '$400.00']]);
  expect(rows('look-overlap-table').map((r) => Array.from(r.children).map((c) => c.textContent))).toEqual([['FNDA', 'FNDB', '1', '40.00%']]);
});

test('nothing left unexpanded: the share is exact; no funds: only the stocks held', async () => {
  await draw(lookThrough({ positions: [AAAA], funds: {}, sectors: {}, fundTickers: new Set() }));
  const head = q('[data-look-companies-table] thead')!.textContent!;
  expect(head).toContain('Share of portfolio');
  expect(head).not.toContain('at least');
  expect(q('[data-empty="look-funds"]')!.textContent).toBe('No funds in the shown accounts: nothing to look through');
  expect(rows('look-companies-table').length).toBe(1);
});

test('the first read: one line in the funds card, the companies wait for it', async () => {
  await draw(main(), true);
  expect(q('[data-empty="look-funds"]')!.textContent).toBe('Reading the holdings of your funds');
  expect(q('[data-card="look-companies"]')).toBeNull();
});

test('the funds list over the companies narrows them and says which of the chosen funds hold each; the sums stay', async () => {
  const { act } = await import('react');
  await draw(main());
  const click = (sel: string) => act(async () => { q(sel)!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  const filters = () => document.querySelectorAll('[data-look-companies-table] [data-filter]').length;
  expect(q('[data-look-funds-pick]')!.textContent).toBe('All funds');
  await click('[data-look-funds-pick] [data-choice-button]');
  expect(Array.from(document.querySelectorAll('[data-choice]')).map((c) => c.getAttribute('data-choice'))).toEqual(['FNDA', 'FNDB']);
  await click('[data-choice="FNDB"] input, [data-choice="FNDB"] button');
  const list = rows('look-companies-table');
  expect(list.map((r) => r.children[1]!.textContent)).toEqual(['FNDB', 'FNDB']);
  expect(list[0]!.textContent).toContain('48.00%');
  expect(q('[data-look-companies-table] thead')!.textContent).toContain('Held by');
  expect([filters(), q('[data-look-funds-pick]')!.textContent]).toEqual([8, 'FNDB']);
  await click('[data-choice-none]');
  expect([rows('look-companies-table').length, filters()]).toEqual([3, 7]);
});
