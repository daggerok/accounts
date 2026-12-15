/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The candle columns of Positions (PDL % ... PYH %, ATH %, Sweep): made-up tickers and prices
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset, Position } from '../../shared/model';
import type { Candle, SymbolCandles } from '../../shared/price-candles';

const fetched: string[] = [];
beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1243/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.fetch = (async (url: string) => { fetched.push(String(url)); return new Response('', { status: 404 }); }) as unknown as typeof fetch;
});
afterAll(() => GlobalRegistrator.unregister());

const entry = (P: Candle, source: SymbolCandles['source'] = 'stocks'): Omit<SymbolCandles, 'source'> & { source: SymbolCandles['source'] } => ({ asOf: '2026-12-04', close: 50, since: '2012-05-18', D: [null, ['2026-12-03', 49, 49, 49], ['2026-12-04', 50, 50, 50]], W: [['2026-11-16', 40, 50, 45], P, ['2026-11-30', 48, 50, 50]], M: [null, null, ['2026-12-01', 48, 50, 50]], Q: [null, null, null], Y: [null, null, null], ath: [null, [60, '2026-01-05']], source });

test('Positions: the twelve candle columns after our ranges, hidden by default; levels, chips with their words, the chip list, both languages', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { RANGES } = await import('../app/price-ranges');
  const { CANDLES, setCandleClock } = await import('../app/price-candles');
  const { setPrefs, DEFAULT_PREFS } = await import('../app/prefs');
  const { lang, loadRu } = await import('../app/i18n');
  await loadRu(); // the Russian lines are a chunk of their own
  setCandleClock(() => Date.UTC(2026, 11, 4, 18));
  setPrefs({ columns: [], hidden: DEFAULT_PREFS.hidden.slice(), search: '', filters: {}, merge: false });
  const asked = ['DIPP', 'BOTH', 'NNNN'];
  RANGES.store.set({ bySource: { stocks: {}, etfs: {} }, loadedAt: Date.now(), failed: [], brands: [], asked });
  CANDLES.store.set({ bySource: { stocks: { DIPP: entry(['2026-11-23', 39, 46, 44]) }, etfs: { BOTH: entry(['2026-11-23', 38, 51, 45], 'etfs') } }, loadedAt: Date.now(), failed: [], brands: [], asked });
  const acct: Account = { number: 'T0000001', name: 'Demo', group: 'G', balance: 1000, asOf: '' };
  const pos = (symbol: string, lastPrice: number): Position => ({ account: acct.number, kind: 'position', symbol, description: `${symbol} DEMO`, quantity: 1, lastPrice, currentValue: lastPrice, fields: {} });
  const ds: Dataset = { version: 1, builtAt: '2026-12-04T15:00:00Z', asOf: null, warnings: [], accounts: [acct], positions: [pos('DIPP', 38), pos('BOTH', 41), pos('NNNN', 10)] };
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Positions ds={ds} accounts={[acct]} />));
  const headKeys = () => Array.from(document.querySelectorAll('[data-positions-head] tr:first-child th')).map((th) => th.getAttribute('data-col'));
  const rowOf = (symbol: string) => Array.from(document.querySelectorAll('[data-positions-box] tbody tr')).find((tr) => tr.querySelector('td')?.textContent?.startsWith(symbol))!;
  const LEVELS = ['pdlPct', 'pdhPct', 'pwlPct', 'pwhPct', 'pmlPct', 'pmhPct', 'pqlPct', 'pqhPct', 'pylPct', 'pyhPct', 'athPct', 'sweep'];
  // hidden by default
  LEVELS.forEach((k) => expect(headKeys()).not.toContain(k));
  // turned on: right after 52W range %, in their order
  await act(async () => { setPrefs({ hidden: DEFAULT_PREFS.hidden.filter((k) => LEVELS.indexOf(k) < 0) }); });
  const keys = headKeys();
  const at = (key: string) => keys.indexOf(key);
  expect(keys.slice(at('range52Pct'), at('range52Pct') + 14)).toEqual(['range52Pct', ...LEVELS, 'todayGlPct']);
  const head = (key: string) => document.querySelector<HTMLElement>(`[data-positions-head] th[data-col="${key}"]`)!;
  // what the head's tooltip says (ui/ColumnHelp.tsx draws it on hover; column-help.test.tsx checks that it does)
  const { COLUMNS } = await import('./position-cols');
  const hint = (key: string) => COLUMNS().find((c) => c.key === key)!.hint!;
  expect(head('pwlPct').textContent).toStartWith('PWL %');
  expect(hint('pwlPct').split('\n')[0]).toBe('PWL % - how far the last price is from the low of the previous week: its lowest daily close. Negative = under it now');
  expect(hint('pwlPct').split('\n').pop()).toBe("Prices are not dividend adjusted: a payout's ex-date drop can look like a swept low");
  expect(hint('pdlPct')).toContain('A day has one close, so PDL % and PDH % are the same number');
  expect(hint('sweep')).toContain('PMH,ATH - take profit candidates');
  // the cells: DIPP 38 against last week's low 39; NNNN no candles
  const cell = (symbol: string, key: string) => rowOf(symbol).querySelectorAll('td')[at(key)]!;
  expect(cell('DIPP', 'pwlPct').textContent).toBe('-2.56%');
  expect(cell('DIPP', 'pwlPct').querySelector<HTMLElement>('[title]')!.title).toBe('$39.00 - the low of the previous week (Nov-23-2026 - Nov-29-2026), its lowest daily close\ncloses to Dec-04-2026, Stocks app');
  expect(cell('NNNN', 'pwlPct').textContent).toBe('--');
  expect(cell('NNNN', 'pwlPct').querySelector<HTMLElement>('[title]')!.title).toBe('no candles for this symbol yet');
  expect(cell('DIPP', 'pqlPct').querySelector<HTMLElement>('[title]')!.title).toBe('the previous quarter has no daily close');
  // the chips: a swept low in slate, a swept high in the theme colour, the words in the tooltip
  const chips = (symbol: string) => Array.from(cell(symbol, 'sweep').querySelectorAll<HTMLElement>('[data-sweep]'));
  expect(chips('BOTH').map((c) => c.textContent)).toEqual(['PWH', 'PWL']);
  expect(chips('BOTH')[0]!.className).toContain('text-brand-strong');
  expect(chips('BOTH')[1]!.className).toContain('text-slate-600');
  expect(chips('DIPP')[0]!.title.split('\n')[0]).toBe('PWL: in the week Nov-23-2026 - Nov-29-2026 the price dipped under the low of the week before ($40.00) to $39.00 and closed back above it at $44.00. A buy-the-dip candidate');
  expect(cell('NNNN', 'sweep').textContent).toBe('--');
  // the list by Sweep offers the nine chips; a pick is the bare chip, and finds BOTH too
  await act(async () => { head('sweep').querySelector<HTMLButtonElement>('[data-choice-button]')!.click(); });
  expect(Array.from(document.querySelectorAll('[data-choice]')).map((e) => e.getAttribute('data-choice'))).toEqual(['PWL', 'PWH', 'PML', 'PMH', 'PQL', 'PQH', 'PYL', 'PYH', 'ATH']);
  await act(async () => { document.querySelector<HTMLInputElement>('[data-choice="PWL"] input')!.click(); });
  const { prefs } = await import('../app/prefs');
  expect(prefs.get().filters.sweep).toBe('PWL');
  expect(['DIPP', 'BOTH', 'NNNN'].map((s) => !!rowOf(s))).toEqual([true, true, false]);
  await act(async () => { setPrefs({ filters: {} }); });
  // Russian: the same codes, the words translated
  await act(async () => { lang.set('ru'); });
  expect(head('pwlPct').textContent).toStartWith('PWL %');
  expect(hint('pwlPct').split('\n')[0]).toBe('PWL % - насколько последняя цена отстоит от минимума прошлой недели: самого низкого дневного закрытия. Минус = сейчас ниже него');
  await act(async () => { lang.set('en'); });
  await act(async () => root.unmount());
  setCandleClock(null);
  expect(fetched).toEqual([]);
});
