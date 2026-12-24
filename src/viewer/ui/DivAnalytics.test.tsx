/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Dividends analytics page on made-up positions and payments: the cards, the numbers they work out, the metric and
// period pills, and the empty history
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset, Position } from '../../shared/model';
import type { Txn, TxnStore } from '../../shared/transactions';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1238/' });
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
const ds = { version: 1, builtAt: 't', asOf: null, accounts: [demo], positions: [
  pos('AAAA', { currentValue: 1000, costBasisTotal: 500, estAnnualIncome: 50, quantity: 10, dividendAmount: 1.25, payDate: '2027-01-15', paymentFrequency: 'Quarterly' }),
  pos('BBBB', { currentValue: 3000, costBasisTotal: 3000, estAnnualIncome: 30, quantity: 30 }),
] } as unknown as Dataset;
const tx = (date: string, net: number, symbol = 'AAAA'): Txn => ({ account: demo.number, date, mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol, qty: 0, net, desc: 'DIVIDEND RECEIVED', cancelled: false });
const store: TxnStore = { version: 1, at: '2026-12-20T00:00:00Z', synced: {}, rows: [tx('2024-01-05', 8), tx('2025-02-10', 10), tx('2026-02-10', 15), tx('2026-12-03', 6, 'BBBB')] };
const q = (sel: string) => document.querySelector<HTMLElement>(sel);

async function draw(s: TxnStore | null) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { setPrefs } = await import('../app/prefs');
  const { DivAnalytics } = await import('./DivAnalytics');
  setPrefs({ allocTab: {} });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<DivAnalytics ds={ds} accounts={[demo]} store={s} today="2026-12-21" />));
}

test('every card draws; the yield, the year so far and the future bars come from the data', async () => {
  await draw(store);
  ['divan-yield', 'divan-dividends', 'divan-holdings', 'divan-diversification', 'divan-growth', 'divan-future', 'divan-received'].forEach((id) => expect(q(`[data-card="${id}"]`)).not.toBeNull());
  expect(q('[data-div-stat="yield"]')?.textContent).toContain('2.00%'); // 80 over 4000
  expect(q('[data-div-stat="year"]')?.textContent).toContain('$21.00');
  expect(q('[data-month-bars="divan-future"]')).not.toBeNull();
  expect(q('[data-divan-calendar-link]')!.getAttribute('href')).toBe('#calendar');
  expect(q('[data-card="divan-diversification"] [data-donut] ul')?.textContent).toContain('AAAA');
  expect(document.body.textContent?.toLowerCase()).not.toContain('rating');
});

test('the metric pills re-rank the holdings; the received card lists by holding', async () => {
  const { act } = await import('react');
  await draw(store);
  expect(q('[data-bar-rows="divan-holdings"] li')?.getAttribute('data-row-key')).toBe('AAAA');
  const pill = (card: string, text: string) => Array.from(document.querySelectorAll<HTMLElement>(`[data-card="${card}"] button`)).find((b) => b.textContent === text)!;
  await act(async () => pill('divan-holdings', 'Yield on cost').click());
  expect(Array.from(document.querySelectorAll('[data-bar-rows="divan-holdings"] li')).map((l) => l.getAttribute('data-row-key'))).toEqual(['AAAA', 'BBBB']);
  await act(async () => pill('divan-received', 'By holding').click());
  expect(Array.from(document.querySelectorAll('[data-bar-rows="divan-received"] li')).map((l) => l.getAttribute('data-row-key'))).toEqual(['AAAA', 'BBBB']); // the year so far: 15 and 6
});

test('with no history the history cards say what they need and the position cards still draw', async () => {
  await draw(null);
  expect(q('[data-empty="divan-dividends"]')).not.toBeNull();
  expect(q('[data-empty="divan-received"]')).not.toBeNull();
  expect(q('[data-card="divan-holdings"] [data-bar-rows]')).not.toBeNull();
});

test('Yield and Dividends stand in one stretched row and fill it, like every pair of the page', async () => {
  await draw(store);
  const row = q('[data-div-analytics]')!;
  expect(row.getAttribute('data-card-row')).toBe('div-analytics');
  expect(row.className).toContain('items-stretch');
  const slot = (id: string) => q(`[data-card="${id}"]`)!.closest('[data-card-slot]')!.className;
  expect(slot('divan-diversification')).toContain('self-start'); // as tall as its content beside the long Yield by holding
  expect(slot('divan-holdings')).not.toContain('self-start');
  expect(row.className).not.toContain('items-start');
  ['divan-yield', 'divan-dividends'].forEach((id) => {
    const card = q(`[data-card="${id}"]`)!;
    expect(card.parentElement!.parentElement).toBe(row);
    expect(card.parentElement!.className).toContain('flex-col');
    expect(card.className).toContain('flex-1');
  });
});

const ids = () => Array.from(document.querySelectorAll('[data-card]')).map((c) => c.getAttribute('data-card'));

test('the order: Future payments and Dividends received side by side, growth below them, the two donut cards last', async () => {
  await draw(store);
  expect(ids()).toEqual(['divan-yield', 'divan-dividends', 'divan-quality', 'divan-future', 'divan-received', 'divan-growth', 'divan-holdings', 'divan-diversification']);
});

test('Average annual growth is not drawn at all while there is no data', async () => {
  await draw({ ...store, rows: [tx('2026-02-10', 15)] });
  expect(ids()).toEqual(['divan-yield', 'divan-dividends', 'divan-quality', 'divan-future', 'divan-received', 'divan-holdings', 'divan-diversification']);
  expect(document.body.textContent).not.toContain('Needs payments in two whole calendar years');
  await draw(null);
  expect(q('[data-card="divan-growth"]')).toBeNull();
});

test('the diversification donut has one list (no security twice) and the Funds and Stocks pills narrow it', async () => {
  const { act } = await import('react');
  await draw(store);
  const card = '[data-card="divan-diversification"]';
  expect(document.querySelectorAll(`${card} li`).length).toBe(2);
  expect(q(`${card} [data-pair="kind"]`)).not.toBeNull();
  const pill = (text: string) => Array.from(document.querySelectorAll<HTMLElement>(`${card} button`)).find((b) => b.textContent === text)!;
  // both made-up tickers are funds (no stock sector or type): Stocks alone leaves nothing, Funds alone keeps both
  await act(async () => pill('Stocks').click());
  expect(q(`${card} [data-pair="kind"]`)!.getAttribute('data-value')).toBe('fund');
  expect(document.querySelectorAll(`${card} li`).length).toBe(2);
});

test('Dividend quality: the numbers of the paying stocks by income, the part of the income they cover, funds never counted', async () => {
  const { act } = await import('react');
  const { CRITERIA } = await import('../app/criteria-feed');
  const { DPS } = await import('../app/dps-feed');
  const { DivAnalytics } = await import('./DivAnalytics');
  const { createRoot } = await import('react-dom/client');
  const years = [2019, 2020, 2021, 2022, 2023, 2024, 2025].map((y, i): [number, number] => [y, 1.1 ** i]);
  const now = Date.now();
  DPS.store.set({ loadedAt: now, asked: ['CCCC'], entries: { CCCC: { asOf: '2026-12-01', years } } });
  CRITERIA.store.set({ loadedAt: now, asked: ['AAAA', 'CCCC'], failed: [], etfs: null, stocks: { entries: { CCCC: { payoutRatio: 40, dividendStreak: 12 } } } } as never);
  const mixed = { ...ds, positions: [...ds.positions, pos('CCCC', { currentValue: 500, estAnnualIncome: 20, quantity: 5, securityType: 'Equity' })] };
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<DivAnalytics ds={mixed} accounts={[demo]} store={store} today="2026-12-21" />));
  expect(q('[data-div-stat="quality-dgr"]')?.textContent).toContain('+10.00%');
  expect(q('[data-div-stat="quality-payout"]')?.textContent).toContain('40.00%');
  expect(q('[data-div-stat="quality-streak"]')?.textContent).toContain('12.0');
  expect(q('[data-div-stat="quality-payout"]')?.textContent).toContain('Covers 20.00% of annual dividend income (1 of 3 paying holdings)');
  expect(q('[data-quality-note]')?.textContent).toContain('80.00%');
});

test('Dividends received over more than 36 months says that its bars are the last ones; a shorter period says nothing', async () => {
  const { act } = await import('react');
  const all = async () => act(async () => Array.from(document.querySelectorAll<HTMLElement>('[data-card="divan-received"] button')).find((b) => b.textContent === 'All')!.click());
  const bars = () => document.querySelectorAll('[data-month-bars="divan-received"] [data-month]').length;
  await draw({ ...store, rows: [tx('2022-01-05', 100), ...store.rows] });
  expect(q('[data-received-note]')).toBeNull(); // the year so far
  await all();
  expect(bars()).toBe(36);
  expect(q('[data-div-stat="received"]')?.textContent).toContain('$139.00');
  expect(q('[data-received-note]')?.textContent).toBe('The bars are the last 36 months, the total is for the whole period');
  await draw(store); // Jan 2024 to Dec 2026: 36 months, every bar is there
  await all();
  expect(bars()).toBe(36);
  expect(q('[data-received-note]')).toBeNull();
});
