/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The range cell (Fidelity's 52W range) and our range % columns in Positions. Made-up tickers and prices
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

test('Positions: our range % columns right after the DRIPs in ascending order, 52W range % the 1Y one and shown by default, percents with the dollars in the tooltip, filter examples in the header, Russian names', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { RANGES } = await import('../app/price-ranges');
  // the ranges below are of 2026-12-04: the clock is pinned to that day, or a feed more than a workday old is skipped
  // and the test fails once the calendar moves on (it did on 2026-12-09)
  const { setCandleClock } = await import('../app/price-candles');
  setCandleClock(() => Date.UTC(2026, 11, 4, 18));
  const { setPrefs, DEFAULT_PREFS } = await import('../app/prefs');
  const { lang, loadRu } = await import('../app/i18n');
  await loadRu(); // the Russian lines are a chunk of their own
  setPrefs({ columns: [], hidden: DEFAULT_PREFS.hidden.slice(), search: '', filters: {}, merge: false });
  const nine = (x: number | null) => RANGE_WINDOWS.map(() => x);
  const young = { asOf: '2026-12-04', close: 24.1, since: '2025-03-05', low: [23.3, 23.3, 23.3, 19.75, 19.75, null, null, null, null], high: [24.1, 24.8, 24.8, 24.8, 24.8, null, null, null, null], source: 'stocks' as const };
  RANGES.store.set({ bySource: { stocks: { BBBB: young }, etfs: { EEEE: { asOf: '2026-12-04', close: 50, since: '2012-05-18', low: nine(40), high: nine(60), source: 'etfs' } } }, loadedAt: Date.now(), failed: [], brands: [], asked: ['BBBB', 'EEEE', 'NNNN'] });
  const acct: Account = { number: 'T0000001', name: 'Demo', group: 'G', balance: 1000, asOf: '' };
  const pos = (symbol: string, lastPrice: number): Position => ({ account: acct.number, kind: 'position', symbol, description: `${symbol} DEMO`, quantity: 1, lastPrice, currentValue: lastPrice, fields: {} });
  const ds: Dataset = { version: 1, builtAt: '2026-12-06T15:00:00Z', asOf: null, warnings: [], accounts: [acct], positions: [pos('BBBB', 24.05), pos('EEEE', 55), pos('NNNN', 10)] };
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Positions ds={ds} accounts={[acct]} />));
  // the first row of the head: one cell a column, Symbol first
  const headKeys = () => Array.from(document.querySelectorAll('[data-positions-head] tr:first-child th')).map((th) => th.getAttribute('data-col'));
  const rowOf = (symbol: string) => Array.from(document.querySelectorAll('[data-positions-box] tbody tr')).find((tr) => tr.querySelector('td')?.textContent?.startsWith(symbol))!;
  // the defaults (owner 2026-12-07): 52W range % right after the DRIPs, Fidelity's 52W range and the other eight hidden
  const first = headKeys();
  // owner 2026-12-12: no DRIP by default, so 52W range % follows Symbol
  expect(first.slice(first.indexOf('symbol'), first.indexOf('symbol') + 3)).toEqual(['symbol', 'range52Pct', 'trAllPct']);
  expect(first).not.toContain('dripAdj');
  expect(first).not.toContain('high52');
  RANGE_WINDOWS.filter((w) => w !== '1Y').forEach((w) => expect(first).not.toContain(`range${w.toLowerCase()}`));
  // read from the ranges loaded although no range column is shown: BBBB 24.05 in 19.75..24.80, EEEE 55 in 40..60, NNNN none
  const pctCell = (symbol: string) => rowOf(symbol).querySelectorAll('td')[first.indexOf('range52Pct')]!;
  expect([pctCell('BBBB').textContent, pctCell('EEEE').textContent, pctCell('NNNN').textContent]).toEqual(['85.15%', '75.00%', '--']);
  expect(pctCell('NNNN').querySelector<HTMLElement>('[title]')!.title).toBe('no price history for this symbol yet');
  expect(pctCell('BBBB').querySelector<HTMLElement>('[title]')!.title).toStartWith('$19.75 - $24.80, closes ');
  const head52 = document.querySelector<HTMLElement>('[data-positions-head] th[data-col="range52Pct"]')!;
  // what the head's tooltip says (ui/ColumnHelp.tsx draws it on hover; column-help.test.tsx checks that it does)
  const { COLUMNS } = await import('./position-cols');
  const hint = (key: string) => COLUMNS().find((c) => c.key === key)!.hint!;
  expect(head52.textContent).toStartWith('52W range %');
  expect(hint('range52Pct').split('\n').slice(-3)).toEqual(['Filter examples:', '>50 - in the upper half of the range', '<=50 - at a discount: in the lower half of the range']);
  expect(hint('range52Pct')).toContain("Fidelity's own 52W range");
  // the nine turned on in the columns window
  await act(async () => { setPrefs({ hidden: DEFAULT_PREFS.hidden.filter((k) => !k.startsWith('range') && k !== 'dripAdj') }); });
  const keys = headKeys();
  const at = (key: string) => keys.indexOf(key);
  expect(keys.slice(at('dripAdj'), at('dripAdj') + 11)).toEqual(['dripAdj', 'range1w', 'range1m', 'range1q', 'range6m', 'range52Pct', 'range2y', 'range3y', 'range5y', 'range10y', 'trAllPct']);
  expect(document.querySelector('[data-positions-head] th[data-col="range1m"]')!.textContent).toStartWith('1M range %');
  // only 1W tells how to find a new weekly low by closes
  expect(hint('range1w').split('\n').pop()).toBe('=0 - at or under every daily close of the last 7 days: a new 1-week low by closes');
  expect(hint('range1m')).not.toContain('=0');
  // per row: the cells with a percent and its bar; BBBB is young: 1W to 52W only; the percent, no dollars, in the cell
  const bars = (symbol: string) => rowOf(symbol).querySelectorAll('[data-range-pct]').length;
  expect([bars('BBBB'), bars('EEEE'), bars('NNNN')]).toEqual([5, 9, 0]);
  expect(rowOf('EEEE').querySelectorAll('td')[at('range1m')]!.textContent).toBe('75.00%');
  const titles = Array.from(document.querySelectorAll<HTMLElement>('[data-positions-box] tbody [title]')).map((e) => e.title);
  expect(titles).toContain('$23.30 - $24.80, closes Nov-04-2026 to Dec-04-2026, Stocks app');
  expect(titles).toContain('prices since Mar-05-2025: under 2 years');
  expect(titles).toContain('no price history for this symbol yet');
  // the dividers follow the sections of the columns window: none between the DRIPs and the ranges (two different topic sections, both ours),
  // none between 10Y range and the TR columns (ours too), one where Gain/loss starts after All TR $
  const dividers = document.querySelector('style[data-dividers]')!.textContent!;
  expect(dividers).not.toContain(`nth-child(${at('range1w') + 1})`);
  expect(dividers).not.toContain(`nth-child(${at('range10y') + 1})`);
  expect(dividers).not.toContain(`nth-child(${at('range10y') + 2})`);
  expect(dividers).toContain(`nth-child(${at('trAllUsd') + 2})`);
  await act(async () => { lang.set('ru'); });
  expect(document.querySelector('[data-positions-head] th[data-col="range1m"]')!.textContent).toStartWith('Диапазон 1М %');
  expect(document.querySelector('[data-positions-head] th[data-col="range52Pct"]')!.textContent).toStartWith('Диапазон 52 нед. %');
  await act(async () => { lang.set('en'); });
  await act(async () => root.unmount());
  setCandleClock(null);
  // the state was fresh and held every symbol: nothing was asked of the network
  expect(fetched).toEqual([]);
});
