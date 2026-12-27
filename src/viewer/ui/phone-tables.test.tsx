/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// On a phone the main number of a table stands right after the name: heads, cells and totals move together, a wider screen
// keeps the table's own order, and nothing of it is written into the saved choices
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

const at = (width: number): void => (window as unknown as { happyDOM: { setViewport: (v: { width: number; height: number }) => void } }).happyDOM.setViewport({ width, height: 844 });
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
const draw = async (node: React.ReactNode): Promise<void> => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => { root.render(node); });
};
const heads = (): string[] => Array.from(document.querySelectorAll('thead tr:first-child th')).map((th) => th.getAttribute('data-col')!);
const texts = (row: string): string[] => Array.from(document.querySelectorAll(`${row} > td`)).map((td) => td.textContent!.trim());

const watch = { row: { symbol: 'AAAA', name: 'Alpha Fund', kind: 'etf' as const, marketCap: 3e11, marketCapText: '$300B', accounts: ['Demo'] }, tax: null };

test('Watchlists: Market cap next to the ticker on a phone, the own order on a wider screen', async () => {
  const { WatchlistTable } = await import('./WatchlistTable');
  at(390);
  const saved = JSON.stringify(localStorage);
  await draw(<WatchlistTable rows={[watch]} />);
  expect(heads()).toEqual(['symbol', 'marketCap', 'name', 'dividends', 'type', 'accounts']);
  expect(texts('tbody tr').slice(0, 3)).toEqual(['AAAA', '$300B', 'Alpha Fund']);
  // the filter box and the sort of a moved column stay its own
  expect(document.querySelectorAll('[data-filter-row] th')[1]!.querySelector('[data-filter="marketCap"]')).not.toBeNull();
  expect(JSON.stringify(localStorage)).toBe(saved);
  at(820);
  await draw(<WatchlistTable rows={[watch]} />);
  expect(heads()).toEqual(['symbol', 'name', 'marketCap', 'dividends', 'type', 'accounts']);
  expect(texts('tbody tr').slice(0, 3)).toEqual(['AAAA', 'Alpha Fund', '$300B']);
});

test('Closed: the totals stand under the same heads as the rows', async () => {
  const { ClosedTable, closedCols } = await import('./ClosedTable');
  const { useTypedTable } = await import('./useTypedTable');
  const row = { key: 'k', symbol: 'AAAA', description: 'Alpha Fund', quantity: 2, cost: 10, proceeds: 17, shortTerm: 3, longTerm: 4, total: 7, totalPercent: 70, avgCost: 5, avgProceeds: 8.5, fillPrice: 8.5, account: { name: 'Demo', number: 'X00001111' }, lots: [] };
  const cols = closedCols([row] as never);
  const Page = () => <ClosedTable cols={cols} table={useTypedTable(cols, [row] as never)} sums={{ cost: 10, proceeds: 17, shortTerm: 3, longTerm: 4, total: 7, totalPercent: 70 } as never} />;
  for (const [width, place] of [[390, 1], [1440, 8]] as const) {
    at(width);
    await draw(<Page />);
    expect(heads()[place]).toBe('total');
    expect(texts('tbody tr')[place]).toBe('$7.00');
    expect(texts('tfoot tr')[place]).toBe('$7.00');
    expect(texts('tfoot tr').length).toBe(heads().length);
  }
});
