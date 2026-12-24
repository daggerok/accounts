/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The reports on made-up positions: Export saves the rows on the screen, filtered and sorted, and a position with no cost
// basis shows "--" on Investments, never $0
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset, Position } from '../../shared/model';
import { savedFile } from '../../shared/fixtures/saved-file';
import type { Report, TableView } from '../app/prefs';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
const roots: Array<{ unmount: () => void }> = [];
afterAll(async () => {
  const { act } = await import('react');
  const { setPrefs } = await import('../app/prefs');
  await act(async () => { roots.forEach((r) => r.unmount()); setPrefs({ report: 'watchlist', tables: {} }); });
  GlobalRegistrator.unregister();
});

const mk = (number: string, name: string): Account => ({ number, name, group: 'Investment', type: 'Brokerage', asOf: '2026-12-01T00:00:00Z' });
const accounts = [mk('X00001111', 'Demo'), mk('X00002222', 'Demo Two')];
const pos = (account: string, symbol: string, extra: Partial<Position>): Position => ({ account, kind: 'position', symbol, description: `Demo ${symbol}`, fields: {}, lastPrice: 10, currentValue: 10, ...extra });
const ds = { version: 1, builtAt: 't', asOf: null, accounts, positions: [
  pos('X00001111', 'AAAA', { costBasisTotal: 1, marketCap: 300 }),
  pos('X00001111', 'BBBB', { costBasisTotal: 1.5, marketCap: 200 }),
  pos('X00001111', 'NOCB', { marketCap: 100 }),
  pos('X00002222', 'CCCC', { costBasisTotal: 1, marketCap: 50 }),
] } as unknown as Dataset;
const q = (sel: string) => document.querySelector<HTMLElement>(sel);

async function draw(report: Report, tables: Record<string, TableView> = {}) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { setPrefs } = await import('../app/prefs');
  const { Reports } = await import('./Reports');
  setPrefs({ report, reportOf: {}, reportTax: {}, tables });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<Reports ds={ds} accounts={accounts} title="All" today="2026-12-21" />));
}
/** the lines of the file a pick of the Export menu saves */
async function save(name: string, item: string): Promise<string[]> {
  const { act } = await import('react');
  return (await savedFile(async () => {
    await act(async () => q(`[data-menu="${name}"] button`)!.click());
    await act(async () => q(`[data-menu="${name}"] [data-menu-item="${item}"]`)!.click());
  })).trim().split('\n');
}

test('Investments: "--" with no cost basis; the CSV of every account has the filtered rows in the order of the sort', async () => {
  const symbols = async () => (await save('investments-export', 'csv')).slice(1).map((l) => l.split(',').slice(0, 2).join(' '));
  await draw('investments');
  expect(q('[data-row-key="NOCB"]')!.textContent).toBe('NOCB--10.00--1.000----');
  expect(await symbols()).toEqual(['Demo BBBB', 'Demo AAAA', 'Demo NOCB', 'Demo Two CCCC']);
  await draw('investments', { 'report-investments': { sort: { key: 'symbol', dir: -1 }, filters: { symbol: '!bbbb' }, types: {} } });
  expect(await symbols()).toEqual(['Demo NOCB', 'Demo AAAA', 'Demo Two CCCC']);
});

test('Watchlist: the text, the TradingView list and the CSV follow the filter and the sort of the table', async () => {
  const { act } = await import('react');
  await draw('watchlist');
  expect(await save('watchlist-export', 'txt')).toEqual(['AAAA', 'BBBB', 'NOCB', 'CCCC']);
  await act(async () => q('[data-watchlist] [data-sort="symbol"]')!.click());
  await act(async () => { const el = q('[data-watchlist] [data-filter="symbol"]') as HTMLInputElement; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, '!aaaa'); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
  expect(await save('watchlist-export', 'txt')).toEqual(['BBBB', 'CCCC', 'NOCB']);
  expect((await save('watchlist-export', 'tradingview'))[1]).toBe('BBBB,CCCC,NOCB');
  expect((await save('watchlist-export', 'csv')).slice(1).map((l) => l.split(',')[0])).toEqual(['BBBB', 'CCCC', 'NOCB']);
});
