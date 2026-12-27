/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Positions on a phone (owner 2026-12-27): the chips of the last trading day stand in the second line, before the name; the head
// folds with the navbar and is out of reach of the keys then. Every name and number is made up (Demo, X00001111, AAAA)
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Dataset } from '../../shared/model';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(async () => {
  (await import('../app/data')).transactions.set(null);
  await GlobalRegistrator.unregister();
});

const DS: Dataset = {
  version: 1, builtAt: '2026-11-25T15:00:00Z', asOf: null, warnings: [],
  accounts: [{ number: 'X00001111', name: 'Demo 1', group: 'G', balance: 300, asOf: '' }],
  positions: [{ account: 'X00001111', kind: 'position', symbol: 'AAAA', description: 'AAAA DEMO', quantity: 10, currentValue: 300, fields: {} }],
};

const mount = async (phone: boolean) => {
  globalThis.matchMedia = ((query: string) => ({ matches: phone && query.indexOf('639.98') >= 0, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof matchMedia;
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { transactions } = await import('../app/data');
  const { setPrefs } = await import('../app/prefs');
  const { nyDay } = await import('../../shared/dates');
  const { tradeWindow } = await import('../../shared/trades-today');
  transactions.set({ version: 1, at: '2026-12-19T10:00:00Z', synced: {}, rows: [{ account: 'X00001111', symbol: 'AAAA', mnemonic: 'BOT', qty: 1, price: 10, date: tradeWindow(nyDay(new Date())).from, cat: '', sub: '', dir: '', net: 0, desc: '', cancelled: false }] });
  setPrefs({ merge: false, tradedToday: false, search: '', filters: {}, positionsOf: 'all' });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const draw = async (folded: boolean) => { await act(async () => { root.render(<Positions ds={DS} accounts={DS.accounts} folded={folded} />); }); };
  await draw(false);
  return { draw, close: async () => { await act(async () => { root.unmount(); }); } };
};
const chip = () => document.querySelector<HTMLElement>('[data-rows] [data-trade-chips="AAAA"]')!;
const symbolHint = () => document.querySelector<HTMLInputElement>('[data-positions-head] input')!.placeholder;

test('a phone puts the chips before the name and keeps the Symbol column narrow; a wider screen keeps them beside the ticker', async () => {
  const phone = await mount(true);
  expect(chip().closest('.cell-scroll')?.textContent).toBe('B +1AAAA DEMO');
  expect(document.querySelector<HTMLElement>('[data-rows] col')!.style.width).toBe('80px');
  expect(symbolHint()).toBe('');
  await phone.close();
  const wide = await mount(false);
  expect(chip().closest('.cell-scroll')).toBeNull();
  expect(symbolHint()).toBe('Symbol');
  expect(parseInt(document.querySelector<HTMLElement>('[data-rows] col')!.style.width, 10)).toBeGreaterThan(166);
  await wide.close();
});

test('the folded head is inert, open again it is not; the choices stay drawn', async () => {
  const page = await mount(true);
  const fold = () => document.querySelector<HTMLElement>('[data-positions-fold]')!;
  expect([fold().dataset.positionsFold, fold().hasAttribute('inert')]).toEqual(['open', false]);
  await page.draw(true);
  expect([fold().dataset.positionsFold, fold().hasAttribute('inert')]).toEqual(['folded', true]);
  expect(fold().querySelectorAll('[data-pair="kind"] button').length).toBe(2);
  await page.draw(false);
  expect([fold().dataset.positionsFold, fold().hasAttribute('inert')]).toEqual(['open', false]);
  await page.close();
});
