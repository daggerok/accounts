/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Growth analytics page on made-up balances (account Demo, tail 1111): the four cards, the period pills, the map and
// its list, and the empty history
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset, Position } from '../../shared/model';
import type { TxnStore } from '../../shared/transactions';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1239/' });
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
const days = (from: string, n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ date: new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10), value: f(i) }));
const history = { [demo.number]: days('2025-01-01', 720, (i) => 1000 + i) };
const make = (h: unknown) => ({ version: 1, builtAt: 't', asOf: null, accounts: [demo], history: h, positions: [
  pos('AAAA', { currentValue: 3000, costBasisTotal: 2000, sector: 'Technology', securityType: 'Equity' }),
  pos('BBBB', { currentValue: 1000, costBasisTotal: 1500, securityType: 'Exchange Traded' }),
] }) as unknown as Dataset;
const q = (sel: string) => document.querySelector<HTMLElement>(sel);

const synced: TxnStore = { version: 1, at: 't', synced: { [demo.number]: '2026-12-01' }, rows: [] };
async function draw(ds: Dataset, store: TxnStore | null = synced) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { setPrefs } = await import('../app/prefs');
  const { GrowthAnalytics } = await import('./GrowthAnalytics');
  setPrefs({ allocTab: {} });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<GrowthAnalytics ds={ds} accounts={[demo]} store={store} />));
}
const pill = (card: string, text: string) => Array.from(document.querySelectorAll<HTMLElement>(`[data-card="${card}"] button`)).find((b) => b.textContent === text)!;

test('every card draws from the history and the positions', async () => {
  await draw(make(history));
  ['growth-value', 'growth-performance', 'growth-returns', 'growth-map'].forEach((id) => expect(q(`[data-card="${id}"]`)).not.toBeNull());
  expect(q('[data-two-lines="growth-value"] [data-line="other"]')).not.toBeNull();
  expect(Array.from(document.querySelectorAll('[data-bar-rows="growth-returns"] li')).map((l) => l.getAttribute('data-row-key'))).toEqual(['2026', '2025']);
  expect(q('[data-tile="AAAA"]')).not.toBeNull();
  expect(q('[data-map-scale]')).not.toBeNull();
});

test('the period pill changes the value card; the list shows the same tiles and Group by regroups', async () => {
  const { act } = await import('react');
  await draw(make(history));
  const before = q('[data-div-stat="value"]')!.textContent;
  await act(async () => pill('growth-value', '1M').click());
  expect(q('[data-div-stat="value"]')!.textContent).toBe(before); // the last value is the same, the period only shortens the line
  await act(async () => pill('growth-map', 'List').click());
  expect(Array.from(document.querySelectorAll('[data-holdings-list] tbody tr')).map((r) => r.getAttribute('data-row-key'))).toEqual(['AAAA', 'BBBB']);
  await act(async () => pill('growth-map', 'Classes').click());
  expect(Array.from(document.querySelectorAll('[data-holdings-list] tbody tr')).map((r) => r.getAttribute('data-row-key'))).toEqual(['Equity', 'ETF']);
});

test('with no balance history the three history cards say what they need and the map still draws', async () => {
  await draw(make(undefined));
  ['growth-value', 'growth-performance', 'growth-returns'].forEach((id) => expect(q(`[data-empty="${id}"]`)).not.toBeNull());
  expect(q('[data-tile="AAAA"]')).not.toBeNull();
});

test('without the transactions the three history cards give no number and the map still draws', async () => {
  await draw(make(history), null);
  ['growth-value', 'growth-performance', 'growth-returns'].forEach((id) => expect(q(`[data-empty="${id}"]`)!.textContent).toContain('Not enough data: the transactions'));
  expect(q('[data-div-stat="value"]')).toBeNull();
  expect(q('[data-tile="AAAA"]')).not.toBeNull();
});

test('two columns: returns, value, performance on the left, only the map on the right; Gain has a percent; the axis labels stand on the left', async () => {
  await draw(make(history));
  const ids = (col: string) => Array.from(document.querySelectorAll(`[data-growth-col="${col}"] [data-card]`)).map((c) => c.getAttribute('data-card'));
  expect(ids('left')).toEqual(['growth-returns', 'growth-value', 'growth-performance']);
  expect(ids('right')).toEqual(['growth-map']);
  expect(q('[data-div-stat="result"]')!.textContent).toMatch(/\([+-]\d+\.\d{2}%\)/);
  expect(q('[data-div-stat="result"]')!.textContent).not.toContain('(--)');
  const axis = q('[data-two-lines="growth-value"] [data-axis-y]')!;
  expect(Array.from(axis.children).map((c) => c.getAttribute('data-axis'))).toEqual(['hi', 'lo']);
  expect(q('[data-two-lines="growth-value"] > div:first-child')!.contains(axis)).toBe(true);
});

test('the map column stretches to the bottom of the left one and the map fills its card (no layout in happy-dom: the classes that do it)', async () => {
  await draw(make(history));
  expect(q('[data-growth-analytics]')!.className).toContain('items-stretch');
  expect(q('[data-growth-analytics]')!.className).not.toContain('items-start');
  expect(q('[data-growth-col="right"]')!.className).toContain('[&>[data-card-slot]]:flex-1');
  expect(q('[data-holdings-map]')!.className).toContain('flex-auto');
  expect(q('[data-holdings-map]')!.parentElement!.className).toContain('flex-1');
});
