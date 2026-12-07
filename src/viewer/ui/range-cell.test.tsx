/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The range cell (52W range and the price ranges 1W to 10Y) and the range columns in Positions. Made-up tickers and prices
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset, Position } from '../../shared/model';
import { RANGE_WINDOWS } from '../../shared/price-ranges';

const fetched: string[] = [];
beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // no network in tests: every request is recorded and answered 404
  globalThis.fetch = (async (url: string) => { fetched.push(String(url)); return new Response('', { status: 404 }); }) as unknown as typeof fetch;
});
afterAll(() => GlobalRegistrator.unregister());

test('the cell: the bar with the diamond and the two prices under it, or "--" with the reason in its tooltip', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { RangeCell } = await import('./RangeCell');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<RangeCell last={55} low={40} high={60} title="$40.00 - $60.00" />));
  const cell = document.querySelector<HTMLElement>('[data-range]')!;
  expect(cell.title).toBe('$40.00 - $60.00');
  expect(cell.textContent).toBe('$40.00$60.00');
  expect(cell.querySelector<HTMLElement>('.rotate-45')!.style.left).toBe('75%');
  await act(async () => root.render(<RangeCell last={55} title="prices since Mar-05-2025: under 2 years" />));
  expect(document.querySelector('[data-range]')).toBeNull();
  expect(document.getElementById('root')!.textContent).toBe('--');
  expect(document.querySelector<HTMLElement>('#root span')!.title).toBe('prices since Mar-05-2025: under 2 years');
  await act(async () => root.render(<RangeCell last={55} low={60} high={60} />));
  expect(document.getElementById('root')!.innerHTML).toBe('--');
  await act(async () => root.unmount());
});

test('Positions: 52W range % shown by default in the place of the 52W range; the nine range columns right after the DRIPs once turned on, drawn from the ranges loaded, a tooltip per cell, Russian names', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { ranges } = await import('../app/price-ranges');
  const { setPrefs, DEFAULT_PREFS } = await import('../app/prefs');
  const { lang } = await import('../app/i18n');
  setPrefs({ columns: [], hidden: DEFAULT_PREFS.hidden.slice(), search: '', filters: {}, merge: false });
  const nine = (x: number | null) => RANGE_WINDOWS.map(() => x);
  const young = { asOf: '2026-12-04', close: 24.1, since: '2025-03-05', low: [23.3, 23.3, 23.3, 19.75, 19.75, null, null, null, null], high: [24.1, 24.8, 24.8, 24.8, 24.8, null, null, null, null], source: 'stocks' as const };
  ranges.set({ bySource: { stocks: { BBBB: young }, etfs: { EEEE: { asOf: '2026-12-04', close: 50, since: '2012-05-18', low: nine(40), high: nine(60), source: 'etfs' } } }, loadedAt: Date.now(), failed: [], brands: [], asked: ['BBBB', 'EEEE', 'NNNN'] });
  const acct: Account = { number: 'T0000001', name: 'Demo', group: 'G', balance: 1000, asOf: '' };
  const pos = (symbol: string, lastPrice: number): Position => ({ account: acct.number, kind: 'position', symbol, description: `${symbol} DEMO`, quantity: 1, lastPrice, currentValue: lastPrice, fields: {} });
  const ds: Dataset = { version: 1, builtAt: '2026-12-06T15:00:00Z', asOf: null, warnings: [], accounts: [acct], positions: [pos('BBBB', 24.05), pos('EEEE', 55), pos('NNNN', 10)] };
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Positions ds={ds} accounts={[acct]} />));
  // the first row of the head: one cell a column, Symbol first
  const headKeys = () => Array.from(document.querySelectorAll('[data-positions-head] tr:first-child th')).map((th) => th.getAttribute('data-col'));
  const rowOf = (symbol: string) => Array.from(document.querySelectorAll('[data-positions-box] tbody tr')).find((tr) => tr.querySelector('td')?.textContent?.startsWith(symbol))!;
  // the defaults (owner 2026-12-07): 52W range % right after Market cap, Fidelity's 52W range and the nine ranges hidden
  const first = headKeys();
  expect(first.slice(first.indexOf('marketCap'), first.indexOf('marketCap') + 2)).toEqual(['marketCap', 'range52Pct']);
  expect(first).not.toContain('high52');
  RANGE_WINDOWS.forEach((w) => expect(first).not.toContain(`range${w.toLowerCase()}`));
  // read from the ranges loaded although no range column is shown: BBBB 24.05 in 19.75..24.80, EEEE 55 in 40..60, NNNN none
  const pctCell = (symbol: string) => rowOf(symbol).querySelectorAll('td')[first.indexOf('range52Pct')]!;
  expect([pctCell('BBBB').textContent, pctCell('EEEE').textContent, pctCell('NNNN').textContent]).toEqual(['85.15%', '75.00%', '--']);
  expect(pctCell('NNNN').querySelector<HTMLElement>('[title]')!.title).toBe('no price history for this symbol yet');
  expect(pctCell('BBBB').querySelector<HTMLElement>('[title]')!.title).toStartWith('$19.75 - $24.80, closes ');
  expect(document.querySelector('[data-positions-head] th[data-col="range52Pct"]')!.textContent).toStartWith('52W range %');
  // the nine turned on in the columns window
  await act(async () => { setPrefs({ hidden: DEFAULT_PREFS.hidden.filter((k) => !k.startsWith('range')) }); });
  const keys = headKeys();
  const at = (key: string) => keys.indexOf(key);
  expect(keys.slice(at('dripAdj'), at('dripAdj') + 11)).toEqual(['dripAdj', 'range1w', 'range1m', 'range1q', 'range6m', 'range1y', 'range2y', 'range3y', 'range5y', 'range10y', 'todayGlPct']);
  expect(document.querySelector('[data-positions-head] th[data-col="range1m"]')!.textContent).toStartWith('1M range');
  // per row: the cells with a bar (52W has no data here); BBBB is young: 1W to 1Y only
  const bars = (symbol: string) => rowOf(symbol).querySelectorAll('[data-range]').length;
  expect([bars('BBBB'), bars('EEEE'), bars('NNNN')]).toEqual([5, 9, 0]);
  const titles = Array.from(document.querySelectorAll<HTMLElement>('[data-positions-box] tbody [title]')).map((e) => e.title);
  expect(titles).toContain('$23.30 - $24.80, closes Nov-04-2026 to Dec-04-2026, Stocks app');
  expect(titles).toContain('prices since Mar-05-2025: under 2 years');
  expect(titles).toContain('no price history for this symbol yet');
  // the dividers: one before 1W range, one after 10Y range
  expect(document.querySelector('style[data-dividers]')!.textContent).toContain(`nth-child(${at('range1w') + 1})`);
  expect(document.querySelector('style[data-dividers]')!.textContent).toContain(`nth-child(${at('range10y') + 2})`);
  await act(async () => { lang.set('ru'); });
  expect(document.querySelector('[data-positions-head] th[data-col="range1m"]')!.textContent).toStartWith('Диапазон 1М');
  expect(document.querySelector('[data-positions-head] th[data-col="range52Pct"]')!.textContent).toStartWith('Диапазон 52 нед. %');
  await act(async () => { lang.set('en'); });
  await act(async () => root.unmount());
  // the state was fresh and held every symbol: nothing was asked of the network
  expect(fetched).toEqual([]);
});
