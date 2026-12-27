/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Closed page draws the made-up store of shared/fixtures/realized-store.ts: the head card with the count and the period
// choice, the table of the closed positions of every shown account (a Roth too), its own saved period, the lots of a row
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Position } from '../../shared/model';
import type { TaxSummary, TaxYtd } from '../../shared/tax-summary';
import { savedFile } from '../../shared/fixtures/saved-file';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  // happy-dom has no `rows` on a table section; the rows motion of the ⤢ table (app/rows-motion-dom.ts) reads it
  if (!('rows' in HTMLTableSectionElement.prototype)) Object.defineProperty(HTMLTableSectionElement.prototype, 'rows', { get(this: HTMLElement) { return this.querySelectorAll('tr'); } });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
const roots: Array<{ unmount: () => void }> = [];
afterAll(async () => {
  // the cards listen to the stores: unmount them before the next test file sets a store without a window
  const { act } = await import('react');
  const { realized } = await import('../app/data');
  await act(async () => { roots.forEach((r) => r.unmount()); realized.set(null); });
  GlobalRegistrator.unregister();
});


const a1111: Account = { number: 'X00001111', name: 'Demo', group: 'Investment', type: 'Brokerage', asOf: '2026-12-01T00:00:00Z' };
const a2222: Account = { number: 'X00002222', name: 'Demo ROTH IRA', group: 'Retirement', type: 'ROTH IRA', asOf: '2026-12-01T00:00:00Z' };
const q = (sel: string) => document.querySelector<HTMLElement>(sel);

test('the page: totals line, the Trader+ columns, a chevron opens the lots, timeframe and search, Export, Totals row', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { REALIZED_STORE } = await import('../../shared/fixtures/realized-store');
  const { realized } = await import('../app/data');
  const { prefs, setPrefs } = await import('../app/prefs');
  const { Closed } = await import('./Closed');
  realized.set(REALIZED_STORE);
  setPrefs({ closedFrame: 'ytd', closedFrom: '', closedTo: '', realizedPeriod: 'YTD' });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<Closed accounts={[a1111, a2222]} positions={[]} today="2026-12-19" />));
  expect(q('[data-closed-count]')?.textContent).toBe('Positions: 3');
  expect(q('[data-closed-total]')?.textContent).toBe('+$37.75');
  expect(q('[data-closed-short]')?.textContent).toBe('+$5.50');
  expect(q('[data-closed-long]')?.textContent).toBe('+$32.25');
  expect(q('[data-closed-total]')?.className).toContain('gain');
  // the typed head: the name of each column comes first, its filter box (with the type badge) after it
  const names = ['Symbol', 'Description', 'Last', 'Quantity', '$ Cost', '$ Proceeds', '$ Short-term G/L', '$ Long-term G/L', '$ Total G/L', '% Total G/L', 'Avg Cost', 'Avg Proceeds', 'Fill Price', 'Account'];
  const heads = Array.from(document.querySelectorAll('[data-closed-table] thead tr:first-child th'));
  expect(heads.map((th) => th.getAttribute('data-col'))).toEqual(['symbol', 'description', 'last', 'quantity', 'cost', 'proceeds', 'shortTerm', 'longTerm', 'total', 'totalPercent', 'avgCost', 'avgProceeds', 'fillPrice', 'account']);
  heads.forEach((th, i) => expect(th.textContent!.startsWith(names[i]!)).toBe(true));
  expect(q('[data-realized-row="CCCC"]')!.textContent).toContain('Demo ROTH IRA *2222');
  expect(q('[data-closed-totals]')!.textContent).toContain('$190.00');
  const chips = Array.from(document.querySelectorAll('button')).find((b) => b.textContent === 'Stocks')!;
  expect(chips.compareDocumentPosition(q('[data-closed-export]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); // Export is the last at the right end
  expect(q('[data-closed-totals]')!.textContent).toContain('+19.87%');
  expect(document.querySelectorAll('[data-closed-totals] td').length).toBe(names.length);
  expect(document.querySelectorAll('[data-closed-lots]').length).toBe(0);
  // several rows open at once; Date Sold newest first with its arrow; the X closes one
  await act(async () => { q('[data-realized-row="AAAA"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  await act(async () => { q('[data-realized-row="CCCC"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(document.querySelectorAll('[data-closed-lots]').length).toBe(2);
  // the lots carry the typed head of the other tables: sorted by Date Sold with its mark, a filter box under every name
  expect(document.querySelectorAll('[data-closed-lots] [data-filter]').length).toBeGreaterThan(0);
  expect(q('[data-closed-lots] [data-sort="sold"]')?.textContent).toContain('▼');
  expect(document.querySelectorAll('[data-realized-lot]').length).toBe(3);
  await act(async () => { q('[data-lots-close]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(document.querySelectorAll('[data-closed-lots]').length).toBe(1);
  // the timeframe: the clear button shows only off the default; Last business day keeps the lots sold on Friday the 18th
  expect(q('[data-timeframe-clear]')).toBeNull();
  await act(async () => { q('[data-timeframe-button]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(Array.from(document.querySelectorAll('[data-frame]')).map((b) => b.getAttribute('data-frame'))).toEqual(['today', 'lastBusinessDay', 'month', 'last31', 'ytd', 'year:2025', 'year:2024', 'year:2023', 'year:2022', 'year:2021', 'custom']);
  await act(async () => { q('[data-frame="lastBusinessDay"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(prefs.get().closedFrame).toBe('lastBusinessDay');
  expect(prefs.get().realizedPeriod).toBe('YTD'); // the card of Taxes keeps its own choice
  expect(q('[data-closed-count]')?.textContent).toBe('Positions: 2');
  expect(q('[data-timeframe-clear]')).not.toBeNull();
  await act(async () => { q('[data-timeframe-clear]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(prefs.get().closedFrame).toBe('ytd');
  await act(async () => setPrefs({ closedFrame: 'today' }));
  expect(q('[data-closed-count]')?.textContent).toBe('Positions: 0');
  expect(q('[data-empty="closed"]')?.textContent).toBe('No closed positions in this timeframe');
  await act(async () => setPrefs({ closedFrame: 'ytd' }));
  expect(q('[data-closed-count]')?.textContent).toBe('Positions: 3');
});

test('a custom range through the From and To fields and Done', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { REALIZED_STORE } = await import('../../shared/fixtures/realized-store');
  const { realized } = await import('../app/data');
  const { prefs, setPrefs } = await import('../app/prefs');
  const { Closed } = await import('./Closed');
  realized.set(REALIZED_STORE);
  setPrefs({ closedFrame: 'ytd', closedFrom: '', closedTo: '' });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<Closed accounts={[a1111, a2222]} positions={[]} today="2026-12-19" />));
  await act(async () => { q('[data-timeframe-button]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  const setValue = (sel: string, v: string) => { const el = q(sel) as HTMLInputElement; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
  await act(async () => { setValue('[data-custom-from]', '2026-02-01'); setValue('[data-custom-to]', '2026-03-31'); });
  await act(async () => { q('[data-custom-done]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(prefs.get()).toMatchObject({ closedFrame: 'custom', closedFrom: '2026-02-01', closedTo: '2026-03-31' });
  expect(q('[data-closed-count]')?.textContent).toBe('Positions: 1'); // BBBB, sold on March 10
  expect(q('[data-timeframe-button]')?.textContent).toContain('Feb-01-2026 - Mar-31-2026');
  // the search narrows the rows and the totals
  await act(async () => setPrefs({ closedFrame: 'ytd' }));
  await act(async () => { const el = q('[data-closed-search]') as HTMLInputElement; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, 'bbbb'); el.dispatchEvent(new Event('input', { bubbles: true })); });
  expect(q('[data-closed-count]')?.textContent).toBe('Positions: 1');
  expect(q('[data-closed-total]')?.textContent).toBe('-$5.00');
  expect(q('[data-closed-total]')?.className).toContain('loss');
});

test('Funds and Stocks chips: the kind of a symbol comes from Positions, a ticker no account holds has none', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { REALIZED_STORE } = await import('../../shared/fixtures/realized-store');
  const { realized } = await import('../app/data');
  const { setPrefs } = await import('../app/prefs');
  const { Closed } = await import('./Closed');
  realized.set(REALIZED_STORE);
  setPrefs({ closedFrame: 'ytd', closedFrom: '', closedTo: '', closedOf: 'all' });
  const held = [{ kind: 'position', symbol: 'BBBB', securityType: 'Equity' }] as unknown as Position[];
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<Closed accounts={[a1111, a2222]} positions={held} today="2026-12-19" />));
  expect(q('[data-closed-count]')?.textContent).toBe('Positions: 3');
  await act(async () => setPrefs({ closedOf: 'stock' }));
  expect(q('[data-closed-count]')?.textContent).toBe('Positions: 1'); // BBBB only
  await act(async () => setPrefs({ closedOf: 'fund' }));
  expect(q('[data-closed-count]')?.textContent).toBe('Positions: 0');
  await act(async () => setPrefs({ closedOf: 'all' }));
  expect(q('[data-closed-count]')?.textContent).toBe('Positions: 3');
});

test('positions without lots: a line under the totals for each reason, following the search', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { REALIZED_STORE } = await import('../../shared/fixtures/realized-store');
  const { realized } = await import('../app/data');
  const { setPrefs } = await import('../app/prefs');
  const { Closed } = await import('./Closed');
  const none = { cost: 500, proceeds: 0, shortTerm: -500, longTerm: null, total: -500 };
  const other = { symbol: 'OTHER', description: 'OTHER DEMO INC', cusip: '000000EE5', ...none };
  const gone = { symbol: 'GONE', description: 'GONE DEMO INC', cusip: '000000FF6', ...none, noLots: true as const };
  const store = structuredClone(REALIZED_STORE);
  store.years['2026']!.X00001111!.positions.push(other, gone);
  realized.set(REALIZED_STORE);
  setPrefs({ closedFrame: 'ytd', closedFrom: '', closedTo: '', closedOf: 'all' });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<Closed accounts={[a1111, a2222]} positions={[]} today="2026-12-19" />));
  expect(q('[data-left-out]')).toBeNull(); // every position has its lots
  await act(async () => realized.set(store));
  expect(q('[data-closed-total]')?.textContent).toBe('+$37.75');
  expect(q('[data-left-pending]')?.textContent).toBe('Not in the totals, their lots and sale days are not read yet: 1. Open Fidelity Positions once');
  expect(q('[data-left-pending]')?.getAttribute('title')).toBe('OTHER');
  expect(q('[data-left-nolots]')?.textContent).toBe('Not in the totals, Fidelity gives no lots and no sale days for them: 1');
  const search = async (v: string) => act(async () => { const el = q('[data-closed-search]') as HTMLInputElement; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });
  await search('gone');
  expect(q('[data-left-pending]')).toBeNull();
  expect(q('[data-left-nolots]')).not.toBeNull();
  await search('');
  // only positions Fidelity gives no lots for: the empty text does not send the owner to Fidelity
  const only = structuredClone(REALIZED_STORE);
  only.years['2026'] = { X00001111: { ...only.years['2026']!.X00001111!, positions: [gone] } };
  await act(async () => realized.set(only));
  expect(q('[data-empty="closed"]')?.textContent).toBe('No closed positions with lots in this timeframe');
});

test('a column filter and a sort: the totals line, the count, the note and Export are of the rows on the screen', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { REALIZED_STORE } = await import('../../shared/fixtures/realized-store');
  const { realized } = await import('../app/data');
  const { setPrefs } = await import('../app/prefs');
  const { Closed } = await import('./Closed');
  const year = REALIZED_STORE.years['2026']!;
  const noLots = { symbol: 'DDDD', description: 'DDDD DEMO INC', cusip: '000000DD4', cost: 1, proceeds: 1, shortTerm: null, longTerm: null, total: 0, noLots: true };
  realized.set({ ...REALIZED_STORE, years: { '2026': { ...year, X00002222: { ...year.X00002222!, positions: [...year.X00002222!.positions, noLots] } } } } as typeof REALIZED_STORE);
  setPrefs({ closedFrame: 'ytd', closedFrom: '', closedTo: '', closedOf: 'all' });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<Closed accounts={[a1111, a2222]} positions={[]} today="2026-12-19" />));
  const press = (sel: string) => act(async () => { q(sel)!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  const save = async () => (await savedFile(() => press('[data-closed-export]'))).trim().split('\n').slice(1).map((l) => l.split(',')[0]);
  expect(await save()).toEqual(['AAAA', 'BBBB', 'CCCC', 'Totals', 'Not in the totals: 1']);
  await press('[data-closed-table] [data-sort="total"]');
  await press('[data-closed-table] [data-sort="total"]');
  expect(await save()).toEqual(['BBBB', 'CCCC', 'AAAA', 'Totals', 'Not in the totals: 1']);
  const type = (key: string, v: string) => act(async () => { const el = q(`[data-closed-table] [data-filter="${key}"]`) as HTMLInputElement; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
  await type('symbol', 'bbbb');
  expect(await save()).toEqual(['BBBB', 'Totals']);
  expect(q('[data-closed-count]')?.textContent).toBe('Positions: 1');
  expect(q('[data-closed-total]')?.textContent).toBe('-$5.00');
  expect(q('[data-closed-totals]')!.textContent).toContain('$45.00');
});

test('Last: the price of a held ticker, -- once no account holds a share of it', async () => {
  const { lastPrices } = await import('../app/closed-trader');
  const held = (symbol: string, quantity: number, lastPrice: number, asOf: string) => ({ account: 'X00001111', kind: 'position', symbol, quantity, lastPrice, asOf, fields: {} }) as unknown as Position;
  expect(lastPrices([held('AAAA', 1, 10, '2026-12-01'), held('AAAA**', 2, 11, '2026-12-02'), held('BBBB', 0, 5, '2026-12-02')])).toEqual(new Map([['AAAA', 11]]));
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { REALIZED_STORE } = await import('../../shared/fixtures/realized-store');
  const { realized } = await import('../app/data');
  const { setPrefs } = await import('../app/prefs');
  const { Closed } = await import('./Closed');
  realized.set(REALIZED_STORE);
  setPrefs({ closedFrame: 'ytd', closedFrom: '', closedTo: '', closedOf: 'all' });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<Closed accounts={[a1111, a2222]} positions={[held('BBBB', 3, 12.5, '2026-12-19')]} today="2026-12-19" />));
  const last = (symbol: string) => q(`[data-realized-row="${symbol}"]`)!.children[2]!.textContent;
  expect(last('BBBB')).toBe('$12.50');
  expect(last('CCCC')).toBe('--');
});
