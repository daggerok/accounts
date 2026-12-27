/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The compounder columns of Positions (plan compounder-tools A-C1): hidden by default, the level cells coloured like the buy
// criteria, the value cells, no row and no dataset. Made-up tickers (DEMO, AAAA, 1111) and a made-up dataset, never real holdings
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset, Position } from '../../shared/model';
import { BASE, files } from '../../shared/fixtures/compounders';

const fetched: string[] = [];
beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1244/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.fetch = (async (url: string) => { fetched.push(String(url)); return new Response('', { status: 404 }); }) as unknown as typeof fetch;
});
afterAll(() => GlobalRegistrator.unregister());

const acct: Account = { number: 'T0000001', name: 'Main', group: 'G', balance: 1000, asOf: '' };
const pos = (symbol: string): Position => ({ account: acct.number, kind: 'position', symbol, description: `${symbol} DEMO`, quantity: 1, lastPrice: 10, currentValue: 10, fields: {} }) as Position;
const ds = (symbols: string[]): Dataset => ({ version: 1, builtAt: '2026-12-11T15:00:00Z', asOf: null, warnings: [], accounts: [acct], positions: symbols.map(pos) });
const json = (body: unknown, ok = true): Response => ({ ok, json: async () => body }) as unknown as Response;

test('Positions: compounder columns hidden by default; levels green and red, values as numbers, no row "--"; none without the dataset', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { COMPOUNDERS, loadCompounders } = await import('../app/compounders-feed');
  const { setPrefs, prefs, DEFAULT_PREFS } = await import('../app/prefs');
  const { lang, loadRu } = await import('../app/i18n');
  await loadRu();
  setPrefs({ columns: [], hidden: DEFAULT_PREFS.hidden.slice(), buySeen: [], search: '', filters: {}, merge: false });
  const symbols = ['DEMO', 'AAAA', '1111'];
  const answers = files();
  COMPOUNDERS.store.set(await loadCompounders(symbols, async (u) => (u in answers ? json(answers[u]) : json({}, false)), Date.now(), null, [BASE]));
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Positions ds={ds(symbols)} accounts={[acct]} />));
  const headKeys = () => Array.from(document.querySelectorAll('[data-positions-head] tr:first-child th')).map((th) => th.getAttribute('data-col')!);
  const rowOf = (symbol: string) => Array.from(document.querySelectorAll('[data-positions-box] tbody tr')).find((tr) => tr.querySelector('td')?.textContent?.startsWith(symbol))!;
  // hidden by default, and remembered as offered
  expect(headKeys().filter((k) => k.startsWith('cs:'))).toEqual([]);
  expect(prefs.get().buySeen.filter((k) => k.startsWith('cs:'))).toEqual(['cs:cDemoA', 'cs:cDemoB', 'cs:~score', 'cs:~average', 'cs:~median', 'cs:~known', 'cs:demoRatio10y', 'cs:demoShare5y']);
  expect(prefs.get().hidden).toContain('cs:demoRatio10y');
  // the owner turns two on
  await act(async () => { setPrefs({ hidden: prefs.get().hidden.filter((k) => k !== 'cs:cDemoA' && k !== 'cs:demoRatio10y') }); });
  const keys = headKeys();
  expect(keys.filter((k) => k.startsWith('cs:'))).toEqual(['cs:cDemoA', 'cs:demoRatio10y']);
  const cell = (symbol: string, key: string) => rowOf(symbol).querySelectorAll('td')[keys.indexOf(key)]!;
  const green = cell('DEMO', 'cs:cDemoA').querySelector<HTMLElement>('[data-score]')!;
  expect(green.textContent).toBe('🅰 +2');
  expect(green.className).toContain('gain');
  expect(green.title).toBe('Demo A 0.5: up to 1, great (+2)');
  const red = cell('AAAA', 'cs:cDemoA').querySelector<HTMLElement>('[data-score]')!;
  expect(red.textContent).toBe('🅰 -2');
  expect(red.className).toContain('loss');
  expect(cell('1111', 'cs:cDemoA').textContent).toBe('--');
  expect(cell('DEMO', 'cs:demoRatio10y').textContent).toBe('0.5');
  expect(cell('AAAA', 'cs:demoRatio10y').textContent).toBe('12.35');
  expect(cell('1111', 'cs:demoRatio10y').textContent).toBe('--');
  // the header: names from the dataset, the hint holds the formula
  const { compounderCols } = await import('./compounder-cols');
  const cols = compounderCols(COMPOUNDERS.store.get(), 'en');
  expect(cols.find((c) => c.key === 'cs:demoRatio10y')!.hint!.split('\n')).toEqual(['made-up ratio over 10 years', 'Prices of 2026-01-01']);
  expect(cols.find((c) => c.key === 'cs:cDemoA')!.group).toBe('Our Compounder criteria');
  expect(cols.find((c) => c.key === 'cs:demoShare5y')!.group).toBe('Our Compounder measures');
  // Russian names
  await act(async () => { lang.set('ru'); });
  expect(document.querySelector<HTMLElement>('[data-positions-head] th[data-col="cs:demoRatio10y"]')!.textContent).toContain('Демо отношение 10 лет');
  await act(async () => { lang.set('en'); });
  // the dataset gone (never published, not answering): its columns leave, the table stays
  await act(async () => { COMPOUNDERS.store.set({ loadedAt: Date.now(), asked: symbols, source: null, version: null }); });
  expect(headKeys().filter((k) => k.startsWith('cs:'))).toEqual([]);
  expect(rowOf('DEMO')).toBeTruthy();
  await act(async () => root.unmount());
  COMPOUNDERS.store.set(null);
  setPrefs({ buySeen: [], hidden: DEFAULT_PREFS.hidden.slice(), filters: {} });
});

test('Positions: computed compounder columns follow the N/A switch of their own filter, in the cell, the sort and the filter', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { COMPOUNDERS, loadCompounders } = await import('../app/compounders-feed');
  const { setPrefs, prefs, DEFAULT_PREFS } = await import('../app/prefs');
  const { lang } = await import('../app/i18n');
  lang.set('en');
  const keys = ['cs:~score', 'cs:~average', 'cs:~median', 'cs:~known'];
  setPrefs({ columns: [], hidden: DEFAULT_PREFS.hidden.slice(), buySeen: [], search: '', filters: {}, merge: false });
  const symbols = ['DEMO', 'AAAA', '1111'];
  const answers = files();
  // DEMO: both criteria known (levels 3 and 1); AAAA: one known (level 3), one N/A; 1111 has no row
  (answers[`${BASE}levels.json`] as { rows: unknown[][] }).rows = [['AAAA', 2, null], ['DEMO', 2, 0], ['ZZZZ', 1, 1]];
  COMPOUNDERS.store.set(await loadCompounders(symbols, async (u) => (u in answers ? json(answers[u]) : json({}, false)), Date.now(), null, [BASE]));
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Positions ds={ds(symbols)} accounts={[acct]} />));
  await act(async () => { setPrefs({ hidden: prefs.get().hidden.filter((k) => keys.indexOf(k) < 0) }); });
  const headKeys = () => Array.from(document.querySelectorAll('[data-positions-head] tr:first-child th')).map((th) => th.getAttribute('data-col')!);
  const text = (symbol: string, key: string) => {
    const tr = Array.from(document.querySelectorAll('[data-positions-box] tbody tr')).find((r) => r.querySelector('td')?.textContent?.startsWith(symbol))!;
    return tr.querySelectorAll('td')[headKeys().indexOf(key)]!.textContent;
  };
  // off (no filter): all criteria count, N/A as 0
  expect([text('DEMO', 'cs:~score'), text('DEMO', 'cs:~average'), text('DEMO', 'cs:~median'), text('DEMO', 'cs:~known')]).toEqual(['4', '2', '2', '2']);
  expect([text('AAAA', 'cs:~score'), text('AAAA', 'cs:~average'), text('AAAA', 'cs:~median'), text('AAAA', 'cs:~known')]).toEqual(['3', '1.5', '1.5', '1']);
  expect(text('1111', 'cs:~score')).toBe('--');
  // the head has Any and the switch only, no level buttons
  const head = (key: string) => document.querySelector<HTMLElement>(`[data-levels="${key}"]`)!;
  expect(head('cs:~average').querySelector('[data-level="good"]')).toBeNull();
  expect(head('cs:~average').querySelector('[data-keep-na]')).not.toBeNull();
  // a filter, then N/A on: AAAA's average is the mean of its one known level
  await act(async () => { setPrefs({ filters: { 'cs:~average': '>-1' } }); });
  await act(async () => { head('cs:~average').querySelector<HTMLButtonElement>('[data-keep-na]')!.click(); });
  expect(prefs.get().filters['cs:~average']).toBe('>-1,?');
  expect(text('AAAA', 'cs:~average')).toBe('3');
  expect(text('AAAA', 'cs:~score')).toBe('3');
  expect(text('AAAA', 'cs:~median')).toBe('1.5'); // its own switch is still off
  expect(text('AAAA', 'cs:~known')).toBe('1');
  // and the filter sees the same number: >2 keeps AAAA (3) with the switch on, drops it (1.5) with it off
  await act(async () => { setPrefs({ filters: { 'cs:~average': '>2,?' } }); });
  expect(text('AAAA', 'cs:~average')).toBe('3');
  await act(async () => { setPrefs({ filters: { 'cs:~average': '>2' } }); });
  const left = Array.from(document.querySelectorAll('[data-positions-box] tbody tr')).map((r) => r.querySelector('td')?.textContent?.slice(0, 4));
  expect(left).not.toContain('AAAA');
  await act(async () => root.unmount());
  COMPOUNDERS.store.set(null);
  setPrefs({ buySeen: [], hidden: DEFAULT_PREFS.hidden.slice(), filters: {} });
});

test('Positions: a click on a computed number opens the breakdown of that row; Esc, ✕ and a click outside close it and the focus returns', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { COMPOUNDERS, loadCompounders } = await import('../app/compounders-feed');
  const { setPrefs, prefs, DEFAULT_PREFS } = await import('../app/prefs');
  const { lang } = await import('../app/i18n');
  lang.set('en');
  const keys = ['cs:~score', 'cs:~average', 'cs:~median', 'cs:~known'];
  setPrefs({ columns: [], hidden: DEFAULT_PREFS.hidden.slice(), buySeen: [], search: '', filters: {}, merge: false });
  const symbols = ['DEMO', 'AAAA'];
  const answers = files();
  // DEMO: levels 2 and 0 (3 and 1 on the scale); AAAA: level 2 and N/A
  (answers[`${BASE}levels.json`] as { rows: unknown[][] }).rows = [['AAAA', 2, null], ['DEMO', 2, 0]];
  COMPOUNDERS.store.set(await loadCompounders(symbols, async (u) => (u in answers ? json(answers[u]) : json({}, false)), Date.now(), null, [BASE]));
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Positions ds={ds(symbols)} accounts={[acct]} />));
  await act(async () => { setPrefs({ hidden: prefs.get().hidden.filter((k) => keys.indexOf(k) < 0) }); });
  const headKeys = () => Array.from(document.querySelectorAll('[data-positions-head] tr:first-child th')).map((th) => th.getAttribute('data-col')!);
  const opener = (symbol: string) => {
    const tr = Array.from(document.querySelectorAll('[data-positions-box] tbody tr')).find((r) => r.querySelector('td')?.textContent?.startsWith(symbol))!;
    return tr.querySelectorAll('td')[headKeys().indexOf('cs:~average')]!.querySelector<HTMLButtonElement>('button[data-computed]')!;
  };
  const dialog = () => document.querySelector<HTMLElement>('[data-score-breakdown]');
  expect(dialog()).toBeNull();
  const button = opener('AAAA');
  button.focus();
  await act(async () => { button.click(); });
  const d = dialog()!;
  expect(d.getAttribute('aria-label') ?? d.querySelector('h2')!.textContent).toContain('AAAA');
  // two criteria: the first has a level and its raw value, the second is N/A; N/A is off here, so the average is over both
  const rows = Array.from(d.querySelectorAll<HTMLElement>('[data-breakdown-row]'));
  expect(rows.map((r) => r.getAttribute('data-breakdown-row'))).toEqual(['cDemoA', 'cDemoB']);
  expect(rows[0]!.querySelector('[data-level]')!.getAttribute('data-level')).toBe('2');
  expect(rows[0]!.querySelector('[data-breakdown-value="demoRatio10y"] b')!.textContent).toBe('12.35');
  expect(rows[1]!.hasAttribute('data-na')).toBe(true);
  expect(rows[1]!.querySelector('[data-level]')!.textContent).toBe('n/a');
  expect(Array.from(d.querySelectorAll('[data-stat]')).map((e) => e.querySelector('.font-semibold')!.textContent)).toEqual(['3', '1.5', '1.5', '1 / 2']);
  expect(d.querySelector('[data-breakdown-mode]')!.getAttribute('data-breakdown-mode')).toBe('off');
  // Esc closes and the focus goes back to the number
  await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(button);
  // ✕ closes
  await act(async () => { opener('DEMO').click(); });
  await act(async () => { dialog()!.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click(); });
  expect(dialog()).toBeNull();
  // a click outside the panel closes
  await act(async () => { opener('DEMO').click(); });
  await act(async () => { (dialog()!.firstElementChild as HTMLElement).click(); });
  expect(dialog()).toBeNull();
  // Russian: own words in Russian, the dataset's names too
  await act(async () => { lang.set('ru'); });
  await act(async () => { opener('DEMO').click(); });
  expect(dialog()!.textContent).toContain('Демо А');
  expect(dialog()!.textContent).toContain('шкала 3 из 3');
  await act(async () => { dialog()!.querySelector<HTMLButtonElement>('button[aria-label]')!.click(); });
  await act(async () => { lang.set('en'); });
  await act(async () => root.unmount());
  COMPOUNDERS.store.set(null);
  setPrefs({ buySeen: [], hidden: DEFAULT_PREFS.hidden.slice(), filters: {} });
});

test('computed columns: every header hint ends with the scale, the criteria names and the click', async () => {
  const { COMPOUNDERS, loadCompounders } = await import('../app/compounders-feed');
  const { compounderCols } = await import('./compounder-cols');
  const answers = files();
  COMPOUNDERS.store.set(await loadCompounders(['DEMO'], async (u) => (u in answers ? json(answers[u]) : json({}, false)), Date.now(), null, [BASE]));
  const cols = compounderCols(COMPOUNDERS.store.get(), 'en').filter((c) => c.computed);
  expect(cols.length).toBe(4);
  cols.forEach((c) => expect(c.hint).toContain('The 2 criteria: Demo A; Demo B. Click a number to see how it was calculated'));
  COMPOUNDERS.store.set(null);
});
