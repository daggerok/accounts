/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Growth analytics page on made-up balances (account Demo, tail 1111): the four cards, the period pills, the map and
// its list, and the empty history
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { packCloses, type ClosesStore } from '../../shared/closes';
import type { Account, Dataset, Position } from '../../shared/model';
import type { Txn, TxnStore } from '../../shared/transactions';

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

test('Value, Performance and Holdings performance carry the same pills; the history ones leave out a year the balances do not cover', async () => {
  await draw(make(history));
  const names = (card: string) => Array.from(document.querySelectorAll(`[data-card="${card}"] [role=radiogroup][aria-label="Period"] [role=radio]`)).map((b) => b.textContent);
  expect(names('growth-map').join(' ')).toBe('Today 2D 3D 1W 2W 3W 1M 2M 3M 4M 6M 9M YTD 1Y 2Y 3Y 5Y All');
  ['growth-value', 'growth-performance'].forEach((id) => expect(names(id)).toEqual(names('growth-map').filter((n) => n !== '2Y' && n !== '3Y' && n !== '5Y')));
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

// SPY rises from 400 by 0.1 a day beside a balance that rises by 1 a day
const spy = (from: string, n: number) => packCloses(days(from, n, (i) => 400 + i / 10).map((p) => ({ date: p.date, close: p.value })))!;
const closesOf = (symbols: ClosesStore['symbols']): ClosesStore => ({ version: 1, at: 't', symbols, asked: {} });

test('Performance: the S&P 500 line and its numbers while SPY has a close for every day, else a line that says there is none', async () => {
  const { act } = await import('react');
  const { closes } = await import('../app/data');
  closes.set(closesOf({ SPY: spy('2025-12-01', 400) }));
  await draw(make(history));
  await act(async () => pill('growth-performance', '1M').click());
  expect(q('[data-div-stat="performance-spx"]')!.textContent).toMatch(/\+0\.\d\d%/);
  expect(q('[data-div-stat="performance-diff"]')).not.toBeNull();
  expect(q('[data-empty="growth-spx"]')).toBeNull();
  await act(async () => pill('growth-performance', 'All').click()); // starts 2025-01-01, before the closes
  expect(q('[data-div-stat="performance-spx"]')).toBeNull();
  expect(q('[data-empty="growth-spx"]')).not.toBeNull();
  await act(async () => closes.set(null));
});

test('Dates is a dropdown of both cards: Done draws the typed days, a day outside the history is refused', async () => {
  const { act } = await import('react');
  const { prefs } = await import('../app/prefs');
  await draw(make(history));
  expect(Array.from(document.querySelectorAll('[data-line-dates]')).map((d) => d.getAttribute('data-line-dates'))).toEqual(['growth-value', 'growth-perf']);
  const open = async () => { await act(async () => q('[data-line-dates="growth-value"] [data-dates-button]')!.click()); };
  await open();
  expect(q('[data-dates-panel]')!.className).toContain('absolute'); // over the card, nothing moves
  const type = async (sel: string, v: string) => {
    const input = q(sel) as HTMLInputElement;
    await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!.call(input, v); input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); });
  };
  const done = () => q('[data-dates-done]') as HTMLButtonElement;
  await type('[data-dates-from]', '2024-01-01');
  expect(done().disabled).toBe(true);
  expect(q('[data-dates-note]')!.getAttribute('data-dates-note')).toBe('refused');
  await type('[data-dates-from]', '2025-01-05');
  await type('[data-dates-to]', '2025-01-11');
  expect(prefs.get().allocTab['growth-value-period']).toBeUndefined(); // nothing before Done
  await act(async () => done().click());
  expect(q('[data-dates-panel]')).toBeNull();
  expect(q('[data-card="growth-value"] [data-div-stat="value"]')!.textContent).toContain('1,010.00');
  expect(prefs.get().allocTab).toMatchObject({ 'growth-value-period': 'custom', 'growth-value-from': '2025-01-05', 'growth-value-to': '2025-01-11' });
  expect(q('[data-card="growth-value"] [role=radio][aria-checked=true]')).toBeNull();
  await act(async () => pill('growth-value', 'All').click());
  expect(q('[data-card="growth-value"] [data-div-stat="value"]')!.textContent).toContain('1,719.00');
});

test('a period of the map: the own total return of a holding from its close of the first day; one without closes is grey and counted', async () => {
  const { act } = await import('react');
  const { closes } = await import('../app/data');
  const { candleToday } = await import('../app/price-candles');
  const day = (n: number) => new Date(Date.parse(`${candleToday()}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const buy = (symbol: string, qty: number, price: number): Txn => ({ account: demo.number, date: day(-900), symbol, cat: 'TR', sub: 'BY', mnemonic: 'BOT', dir: '', desc: '', cancelled: false, qty, net: -qty * price, price });
  closes.set(closesOf({ AAAA: packCloses(days(day(-900), 901, () => 200).map((p) => ({ date: p.date, close: p.value })))! }));
  const ds = make(history);
  ds.positions.forEach((p) => { p.quantity = 10; });
  await draw(ds, { ...synced, rows: [buy('AAAA', 10, 200), buy('BBBB', 10, 150)] });
  await act(async () => pill('growth-map', '1Y').click());
  expect(q('[data-tile="AAAA"]')!.title).toContain('+50.00% (+$1,000.00)'); // 3000 now, 10 x 200 a year ago
  expect(q('[data-tile="BBBB"]')!.title).toContain('no closing price for');
  expect(q('[data-map-missing]')!.textContent).toContain('1 of 2');
  await act(async () => pill('growth-map', '5Y').click()); // bought 900 days ago: from the first buy
  expect(q('[data-map-young]')!.textContent).toContain('2 of 2');
  await act(async () => pill('growth-map', 'Currencies').click());
  expect(q('[data-tile="No currency"]')!.title).toContain('No currency given');
  await act(async () => closes.set(null));
});

test('Display sold lists what was sold in full, a security still held is not in it', async () => {
  const { act } = await import('react');
  const { realized } = await import('../app/data');
  await draw(make(history));
  const button = () => Array.from(document.querySelectorAll<HTMLElement>('[data-card="growth-map"] [role=switch]')).find((b) => b.textContent === 'Display sold')!;
  expect(q('[data-sold]')).toBeNull();
  await act(async () => button().click());
  expect(q('[data-empty="growth-sold"]')!.textContent).toContain('Update the script');
  const lots = (cost: number, proceeds: number) => [{ acquired: '2026-01-05', sold: '2026-02-05', quantity: 1, cost, proceeds, gain: proceeds - cost, term: 'short' as const }];
  const closed = (symbol: string, cost: number, proceeds: number) => ({ symbol, description: `Demo ${symbol}`, cusip: '', cost, proceeds, shortTerm: proceeds - cost, longTerm: null, total: proceeds - cost, lots: lots(cost, proceeds) });
  await act(async () => realized.set({ version: 1, at: 't', years: { 2026: { [demo.number]: { shortTerm: 0, longTerm: 0, total: 0, washShort: null, washLong: null, positions: [closed('AAAA', 10, 20), closed('ZZZZ', 100, 125)] } } } }));
  expect(Array.from(document.querySelectorAll('[data-sold-list] tbody tr')).map((r) => r.getAttribute('data-row-key'))).toEqual(['ZZZZ']);
  expect(q('[data-sold-list] tbody tr')!.children[1]!.textContent).toContain('+$25.00'); // seen without a sideways scroll
  expect(q('[data-sold-total]')!.textContent).toContain('+$25.00 (+25.00%)');
  expect(q('[data-sold-note]')!.textContent).toContain('2026');
  await act(async () => realized.set(null));
});
