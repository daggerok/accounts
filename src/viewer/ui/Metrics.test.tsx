/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Metrics page on made-up data (account Demo, tail 1111): TWR with and without an S&P 500 series, P/E, beta, Sharpe and Sortino, and every empty state
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset, Position } from '../../shared/model';
import type { TxnStore } from '../../shared/transactions';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1241/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
const roots: Array<{ unmount: () => void }> = [];
afterAll(async () => {
  const { act } = await import('react');
  await act(async () => { roots.forEach((r) => r.unmount()); });
  GlobalRegistrator.unregister();
});

const demo: Account = { number: 'X00001111', name: 'Demo', group: 'Investment', type: 'Brokerage', asOf: '2026-12-01T00:00:00Z', balance: 4000 };
const pos = (symbol: string, extra: Partial<Position>): Position => ({ account: demo.number, kind: 'position', symbol, description: `Demo ${symbol}`, fields: {}, ...extra });
const day = (i: number): string => new Date(Date.UTC(2025, 11, 1) + i * 86_400_000).toISOString().slice(0, 10);
// 300 daily balances: +1% then -0.5%, so a year of returns exists
const history = (n: number) => ({ [demo.number]: Array.from({ length: n }, (_, i) => ({ date: day(i), value: 1000 * (1.01 * 0.995) ** Math.floor(i / 2) * (i % 2 ? 1.01 : 1) })) });
const ds = (n: number, withBeta: boolean) => ({ version: 1, builtAt: 't', asOf: null, accounts: [demo], history: history(n), betas: withBeta ? { AAAA: { beta: 1.5, source: 'stock5y', asOf: 'x' }, BBBB: { beta: 0.5, source: 'stock5y', asOf: 'x' } } : undefined, positions: [
  pos('AAAA', { securityType: 'Equity', currentValue: 2000, fields: { pe_ratio: 20 } }),
  pos('BBBB', { securityType: 'Equity', currentValue: 2000, fields: { pe_ratio: 40 } }),
  pos('CCCC', { securityType: 'Equity', currentValue: 100, fields: {} }),
  pos('SPAXX**', { kind: 'core', currentValue: 0, secYield: 4 }),
] } as unknown as Dataset);
const q = (sel: string) => document.querySelector<HTMLElement>(sel);

const synced: TxnStore = { version: 1, at: 't', synced: { [demo.number]: '2026-12-01' }, rows: [] };
async function draw(data: Dataset, spy: boolean, store: TxnStore | null = synced) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { closes } = await import('../app/data');
  const { Metrics } = await import('./Metrics');
  roots.splice(0).forEach((r) => r.unmount());
  const last = data.history![demo.number]!.length - 1;
  await act(async () => { closes.set(spy ? { version: 1, at: 't', symbols: { SPY: { from: day(0), asOf: day(last), days: Array.from({ length: last + 1 }, (_, i) => i), closes: Array.from({ length: last + 1 }, (_, i) => 100 + i / 10) } }, asked: {} } : null); });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<Metrics ds={data} accounts={[demo]} store={store} />));
}

test('with a year of history, SPY closes and betas: every card shows its number', async () => {
  await draw(ds(300, true), true);
  expect(q('[data-div-stat="twr"]')!.textContent).toContain('%');
  expect(q('[data-div-stat="spx"]')).not.toBeNull();
  expect(q('[data-div-stat="diff"]')).not.toBeNull();
  expect(q('[data-div-stat="pe"]')!.textContent).toContain('30x'); // (20 + 40) / 2 weighted by equal values
  expect(q('[data-div-stat="pe"]')!.textContent).toContain('2 of 3 positions');
  expect(q('[data-div-stat="beta"]')!.textContent).toContain('β');
  expect(q('[data-scale="beta"] [data-scale-tick="Market"]')).not.toBeNull();
  expect(q('[data-div-stat="sharpe"]')!.textContent).toMatch(/\d\.\d\d/);
  expect(q('[data-div-stat="sortino"]')!.textContent).toMatch(/\d\.\d\d/);
  expect(q('[data-div-stat="sharpe"]')!.textContent).toContain('Risk-free rate 4.00% a year');
});

test('no SPY closes: only the portfolio number and a line saying there is no series, never an invented index', async () => {
  await draw(ds(300, true), false);
  expect(q('[data-div-stat="twr"]')).not.toBeNull();
  expect(q('[data-div-stat="spx"]')).toBeNull();
  expect(q('[data-div-stat="diff"]')).toBeNull();
  expect(q('[data-empty="metrics-spx"]')!.textContent).toContain('No S&P 500 series');
});

test('a short history: Sharpe and Sortino say not enough data; no betas: the beta card says so', async () => {
  await draw(ds(60, false), false);
  expect(q('[data-empty="metrics-sharpe"]')!.textContent).toContain('Not enough data');
  expect(q('[data-empty="metrics-sortino"]')!.textContent).toContain('Not enough data');
  expect(q('[data-empty="metrics-beta"]')).not.toBeNull();
  expect(q('[data-div-stat="beta"]')).toBeNull();
});

test('no history at all: the TWR card asks for the balance history; no stock has a P/E: the P/E card says so', async () => {
  const bare = { ...ds(0, false), history: undefined, positions: [pos('CCCC', { securityType: 'Equity', currentValue: 100, fields: {} })] } as unknown as Dataset;
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Metrics } = await import('./Metrics');
  roots.splice(0).forEach((r) => r.unmount());
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<Metrics ds={bare} accounts={[demo]} store={null} />));
  expect(q('[data-empty="metrics-twr"]')!.textContent).toContain('Needs the balance history');
  expect(q('[data-empty="metrics-pe"]')!.textContent).toContain('No P/E read');
});

test('XIRR beside the TWR: the period return under a year, a yearly rate from a year on, the same money in SPY; TWR and XIRR are a card each with the same period pills', async () => {
  const { prefs, setPrefs } = await import('../app/prefs');
  setPrefs({ allocTab: { ...prefs.get().allocTab, 'metrics-twr-period': 'all' } });
  await draw(ds(300, true), true);
  expect(q('[data-div-stat="xirr"]')!.textContent).toContain('XIRR over 299 days, not a yearly rate');
  // no money moved: the XIRR of the span is its TWR, and SPY's is its price change
  const num = (id: string) => q(`[data-div-stat="${id}"] .num`)!.textContent;
  expect(num('xirr')).toBe(num('twr'));
  expect(num('xirr-spy')).toBe(num('spx'));
  expect(q('[data-div-stat="xirr-diff"]')).not.toBeNull();
  expect(q('[data-card="metrics-twr"] [data-div-stat="xirr"]')).toBeNull();
  expect(q('[data-card="metrics-xirr"] [data-div-stat="xirr"]')).not.toBeNull();
  ['metrics-twr', 'metrics-xirr'].forEach((id) => expect(document.querySelectorAll(`[data-card="${id}"] [role=radio]`).length).toBe(14)); // no 1Y, 2Y, 3Y, 5Y in 300 days
  expect(document.querySelector('[data-metrics] .lg\\:col-span-2')).toBeNull();
  await draw(ds(500, true), true);
  expect(q('[data-div-stat="xirr"]')!.textContent).toContain('XIRR, a year');
});

test('the returns and ratios need the transactions of every shown account; no SPY closes: only the portfolio XIRR', async () => {
  await draw(ds(300, true), true, null);
  expect(q('[data-div-stat="twr"]')).toBeNull();
  expect(q('[data-div-stat="xirr"]')).toBeNull();
  expect(q('[data-empty="metrics-twr"]')!.textContent).toContain('Not enough data: the transactions');
  ['sharpe', 'sortino'].forEach((id) => {
    expect(q(`[data-div-stat="${id}"]`)).toBeNull();
    expect(q(`[data-empty="metrics-${id}"]`)!.textContent).toContain('Not enough data: the transactions');
  });
  await draw(ds(300, true), false);
  expect(q('[data-div-stat="xirr"]')).not.toBeNull();
  expect(q('[data-div-stat="xirr-spy"]')).toBeNull();
});

test('every card explains itself in plain words: an example and how to use or read the number, no formula', async () => {
  const hints = () => [...document.querySelectorAll('[data-metrics] [data-title-hint]')].map((b) => b.getAttribute('data-title-hint')!);
  await draw(ds(300, true), true);
  expect(hints().length).toBe(6);
  hints().forEach((h) => { expect(h).toContain('Example: '); expect(h).toMatch(/How to (use|read) it: /); expect(h).not.toMatch(/sqrt|std|deviation/); });
});
