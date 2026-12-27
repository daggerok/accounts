/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Positions bought or sold today (owner 2026-12-19): the row tint, the B / S chips with their tooltip, the merged line and
// the Last trading day switch with the Found totals. Every name and number is made up (Demo, X00001111, X00002222, AAAA)
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Dataset, Position } from '../../shared/model';
import type { Txn } from '../../shared/transactions';

let animate: unknown;
beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const proto = Element.prototype as unknown as { animate?: unknown };
  animate = proto.animate;
  proto.animate = undefined;
});
afterAll(async () => {
  // the stores are module singletons shared with the other test files: leave them as found
  (await import('../app/data')).transactions.set(null);
  (await import('../app/prefs')).setPrefs({ merge: false, tradedToday: false, search: '', filters: {} });
  (Element.prototype as unknown as { animate?: unknown }).animate = animate;
  GlobalRegistrator.unregister();
});

const pos = (account: string, symbol: string, currentValue: number): Position => ({ account, kind: 'position', symbol, description: `${symbol} DEMO`, quantity: 10, currentValue, fields: {} });
const DS: Dataset = {
  version: 1, builtAt: '2026-11-25T15:00:00Z', asOf: null, warnings: [],
  accounts: [{ number: 'X00001111', name: 'Demo 1', group: 'G', balance: 300, asOf: '' }, { number: 'X00002222', name: 'Demo 2', group: 'G', balance: 300, asOf: '' }],
  positions: [pos('X00001111', 'AAAA', 300), pos('X00001111', 'BBBB', 200), pos('X00001111', 'CCCC', 100), pos('X00002222', 'AAAA', 50)],
};

const mount = async (merge: boolean, tradedToday = false) => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { transactions } = await import('../app/data');
  const { setPrefs } = await import('../app/prefs');
  const { nyDay } = await import('../../shared/dates');
  const { tradeWindow } = await import('../../shared/trades-today');
  const { loadRu } = await import('../app/i18n');
  await loadRu();
  const day = tradeWindow(nyDay(new Date())).from; // the first day of the window: Friday on a weekend, today on a weekday
  const row = (o: Partial<Txn> & { account: string; symbol: string; mnemonic: string; qty: number }): Txn => ({ date: day, cat: '', sub: '', dir: '', net: 0, desc: '', cancelled: false, ...o });
  transactions.set({ version: 1, at: '2026-12-19T10:00:00Z', synced: {}, rows: [
    row({ account: 'X00001111', symbol: 'AAAA', mnemonic: 'BOT', qty: 0.5, price: 10 }),
    row({ account: 'X00001111', symbol: 'BBBB', mnemonic: 'SLD', qty: -0.2, price: 20 }),
    row({ account: 'X00002222', symbol: 'AAAA', mnemonic: 'BOT', qty: 1, price: 11 }),
    row({ account: 'X00001111', symbol: 'CCCC', mnemonic: 'BOT', qty: 3, date: '2000-01-01' }),
  ] });
  setPrefs({ merge, tradedToday, search: '', filters: {}, positionsOf: 'all', sort: { key: 'symbol', dir: 1 } });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<Positions ds={DS} accounts={DS.accounts} />); });
  return { act, root, setPrefs };
};
const rowOf = (symbol: string, at = 0): HTMLElement => Array.from(document.querySelectorAll<HTMLElement>('tr')).filter((r) => r.querySelector(`[data-ticker="${symbol}"],td`)?.textContent?.startsWith(symbol))[at]!;
const chips = (r: HTMLElement) => Array.from(r.querySelectorAll('[data-trade-chip]')).map((c) => c.textContent);

test('rows bought or sold today are tinted and carry their chips; the others are not', async () => {
  const { act, root } = await mount(false);
  expect(rowOf('AAAA').className).toContain('traded-today');
  expect(chips(rowOf('AAAA'))).toEqual(['B +0.5']);
  expect(rowOf('BBBB').className).toContain('traded-today');
  expect(chips(rowOf('BBBB'))).toEqual(['S -0.2']);
  expect(rowOf('CCCC').className).not.toContain('traded-today'); // traded long ago
  expect(chips(rowOf('CCCC'))).toEqual([]);
  expect(rowOf('AAAA', 1).className).toContain('traded-today'); // the other account's own row
  await act(async () => { root.unmount(); });
});

test('the tooltip opens on the pointer and names the day numbers', async () => {
  const { act, root } = await mount(false);
  const chip = rowOf('BBBB').querySelector<HTMLElement>('[data-trade-chips]')!;
  await act(async () => { chip.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); chip.dispatchEvent(new PointerEvent('pointerenter')); });
  const tip = document.querySelector('[role="tooltip"]');
  expect(tip?.textContent).toContain('Sold: 0.2 shares');
  expect(tip?.textContent).toContain('$20.00');
  await act(async () => { root.unmount(); });
});

test('merged: one line per ticker carries the sum of the shown accounts', async () => {
  const { act, root } = await mount(true);
  expect(chips(rowOf('AAAA'))).toEqual(['B +1.5']);
  expect(rowOf('AAAA').className).toContain('traded-today');
  await act(async () => { root.unmount(); });
});

test('Last trading day keeps only the rows traded in it and says how many were found', async () => {
  const { act, root } = await mount(false, true);
  expect(rowOf('CCCC')).toBeUndefined();
  expect(rowOf('AAAA')).toBeDefined();
  expect(document.querySelector('[data-positions-box]')!.textContent).toContain('Found: 3');
  await act(async () => { root.unmount(); });
});

test('Sold out: off by default; on, a ticker sold out stands reddish with what is known, in no total', async () => {
  const { act, root, setPrefs } = await mount(false, true);
  const { prefs } = await import('../app/prefs');
  const { transactions } = await import('../app/data');
  const store = transactions.get()!;
  await act(async () => transactions.set({ ...store, rows: store.rows.concat({ ...store.rows[1]!, symbol: 'DDDD', qty: -7 }) }));
  expect(rowOf('DDDD')).toBeUndefined();
  const total = () => document.querySelector('tr[data-key="found"]')!.textContent;
  const before = total();
  const box = Array.from(document.querySelectorAll<HTMLElement>('[role="switch"]')).find((b) => b.textContent === 'Sold out')!;
  await act(async () => { box.click(); });
  expect(prefs.get().soldToday).toBe(true);
  const row = rowOf('DDDD');
  expect(row.className).toBe('sold-today');
  expect(chips(row)).toEqual(['S -7']);
  // no value is made up: the value, the price and the day's gain are the empty mark
  const cell = (key: string) => row.children[Array.from(document.querySelectorAll('[data-positions-head] thead tr:first-child th')).findIndex((th) => th.getAttribute('data-col') === key)]?.textContent;
  expect([cell('currentValue'), cell('todayGl'), cell('totalGl'), cell('quantity')]).toEqual(['--', '--', '--', '7']);
  expect(total()).toBe(before);
  // only in the Last trading day view
  await act(async () => setPrefs({ tradedToday: false }));
  expect(rowOf('DDDD')).toBeUndefined();
  expect(Array.from(document.querySelectorAll('[role="switch"]')).some((b) => b.textContent === 'Sold out')).toBe(false);
  setPrefs({ soldToday: false });
  await act(async () => { root.unmount(); });
});
