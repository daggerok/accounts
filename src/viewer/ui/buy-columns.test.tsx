/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The buy criteria columns of Positions (plan buy-scorecards A1): hidden by default, the cells, the level buttons and the
// filters over three criteria. Made-up tickers (Demo, Half, 1111) and an inline file, never real holdings
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset, Position } from '../../shared/model';
import { FILE, THREE } from '../../shared/fixtures/criteria';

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

test('Positions: buy columns hidden by default, a cell with its why line, an N/A cell with its reason, in both languages', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { CRITERIA, sourceOf } = await import('../app/criteria-feed');
  const { setPrefs, prefs, DEFAULT_PREFS } = await import('../app/prefs');
  const { lang, loadRu } = await import('../app/i18n');
  await loadRu();
  setPrefs({ columns: [], hidden: DEFAULT_PREFS.hidden.slice(), buySeen: [], search: '', filters: {}, merge: false });
  const symbols = ['Demo', '1111'];
  CRITERIA.store.set({ loadedAt: Date.now(), asked: symbols, failed: [], stocks: sourceOf(FILE, symbols), etfs: null });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Positions ds={ds(symbols)} accounts={[acct]} />));
  const headKeys = () => Array.from(document.querySelectorAll('[data-positions-head] tr:first-child th')).map((th) => th.getAttribute('data-col')!);
  const rowOf = (symbol: string) => Array.from(document.querySelectorAll('[data-positions-box] tbody tr')).find((tr) => tr.querySelector('td')?.textContent?.startsWith(symbol))!;
  // hidden by default, and remembered as offered
  expect(headKeys().filter((k) => k.startsWith('buy:'))).toEqual([]);
  expect(prefs.get().buySeen).toContain('buy:cPe');
  expect(prefs.get().hidden).toContain('buy:cPe');
  // the owner turns two on
  await act(async () => { setPrefs({ hidden: prefs.get().hidden.filter((k) => k !== 'buy:cPe' && k !== 'buy:dividendsSum') }); });
  const keys = headKeys();
  expect(keys.filter((k) => k.startsWith('buy:'))).toEqual(['buy:cPe', 'buy:dividendsSum']);
  const at = (k: string) => keys.indexOf(k);
  const cell = (symbol: string, key: string) => rowOf(symbol).querySelectorAll('td')[at(key)]!;
  // cPe -2: red, the why line in the tooltip
  const red = cell('Demo', 'buy:cPe').querySelector<HTMLElement>('[data-score]')!;
  expect(red.textContent).toBe('💰 -2');
  expect(red.className).toContain('loss');
  expect(red.title).toBe('P/E 39.2: up to 50, bad (-2)');
  // a bank: N/A in grey, the reason in the tooltip
  const na = cell('1111', 'buy:cPe').querySelector<HTMLElement>('[data-score]')!;
  expect(na.textContent).toBe('n/a');
  expect(na.className).toContain('text-muted');
  expect(na.title).toBe('not applicable: bank');
  expect(cell('Demo', 'buy:dividendsSum').textContent).toBe('n/a'); // the file has no dividendsSum field for these defs: judged unknown
  // the header: name with its icon, the tip and the two filter examples
  const head = document.querySelector<HTMLElement>('[data-positions-head] th[data-col="buy:cPe"]')!;
  expect(head.textContent).toContain('💰 P/E');
  const { COLUMNS } = await import('./position-cols');
  const { criteriaCols } = await import('./criteria-cols');
  const hint = criteriaCols(CRITERIA.store.get(), 'en').find((c) => c.key === 'buy:cPe')!.hint!;
  expect(hint.split('\n')).toEqual(['Price per dollar of yearly profit', '>0 - good or better', '>0,? - good or N/A (comma = OR, ? = no data, space = AND)']);
  expect(COLUMNS().some((c) => c.key.startsWith('buy:'))).toBe(false);
  // Russian
  await act(async () => { lang.set('ru'); });
  expect(cell('1111', 'buy:cPe').querySelector<HTMLElement>('[data-score]')!.title).toBe('неприменимо: банк');
  expect(cell('Demo', 'buy:cPe').querySelector<HTMLElement>('[data-score]')!.title).toBe('P/E 39.2: до 50, плохо (-2)');
  await act(async () => { lang.set('en'); });
  await act(async () => root.unmount());
  CRITERIA.store.set(null);
  setPrefs({ buySeen: [], hidden: DEFAULT_PREFS.hidden.slice(), filters: {} });
  // the 52W range % column reads its feed; the criteria files are read only while one of their columns is shown or the columns window is open
  expect(fetched.filter((u) => u.includes('criteria'))).toEqual([]);
});

test('Positions: Good in three criterion columns lists only the rows green in all three; N/A brings the rows with no data back', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { CRITERIA, sourceOf } = await import('../app/criteria-feed');
  const { setPrefs, prefs, DEFAULT_PREFS } = await import('../app/prefs');
  const names = ['cDivCover', 'cStreak', 'cChowder'];
  const keys3 = names.map((n) => `buy:${n}`);
  setPrefs({ columns: [], hidden: DEFAULT_PREFS.hidden.slice(), buySeen: keys3.slice(), search: '', filters: {}, merge: false });
  const symbols = ['Demo', 'Half', '1111'];
  CRITERIA.store.set({ loadedAt: Date.now(), asked: symbols, failed: [], stocks: sourceOf(THREE, symbols), etfs: null });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Positions ds={ds(symbols)} accounts={[acct]} />));
  await act(async () => { setPrefs({ hidden: prefs.get().hidden.filter((k) => keys3.indexOf(k) < 0) }); });
  const rows = () => Array.from(document.querySelectorAll('[data-positions-box] tbody tr')).map((tr) => tr.querySelector('td')?.textContent?.slice(0, 4) ?? '').filter((s) => ['Demo', 'Half', '1111'].some((x) => s.startsWith(x.slice(0, 4))));
  expect(rows().sort()).toEqual(['1111', 'Demo', 'Half']);
  const level = (key: string, id: string) => document.querySelector<HTMLButtonElement>(`[data-levels="${key}"] [data-level="${id}"]`)!;
  for (const k of keys3) await act(async () => { level(k, 'good').click(); });
  expect(prefs.get().filters).toEqual({ 'buy:cDivCover': '>0', 'buy:cStreak': '>0', 'buy:cChowder': '>0' });
  expect(rows()).toEqual(['Demo']);
  // N/A on the first column: the bank (no data in all three) still fails the other two, Half fails cStreak
  const keep = (key: string) => document.querySelector<HTMLButtonElement>(`[data-levels="${key}"] [data-keep-na]`)!;
  for (const k of keys3) await act(async () => { keep(k).click(); });
  expect(prefs.get().filters['buy:cStreak']).toBe('>0,?');
  expect(rows().sort()).toEqual(['1111', 'Demo']);
  expect(keep('buy:cStreak').getAttribute('data-keep-na')).toBe('on');
  expect(level('buy:cStreak', 'good').getAttribute('aria-pressed')).toBe('true');
  // Any clears one filter
  await act(async () => { level('buy:cStreak', 'any').click(); });
  expect(prefs.get().filters['buy:cStreak']).toBeUndefined();
  // Bad (<0, to find what to sell): only Half (-2) in cStreak; N/A on brings the row with no data back
  await act(async () => { level('buy:cStreak', 'bad').click(); });
  expect(prefs.get().filters['buy:cStreak']).toBe('<0');
  expect(rows()).toEqual(['Half']);
  expect(level('buy:cStreak', 'bad').getAttribute('aria-pressed')).toBe('true');
  expect(keep('buy:cStreak').textContent).toBe('N/A');
  await act(async () => { keep('buy:cStreak').click(); });
  expect(prefs.get().filters['buy:cStreak']).toBe('<0,?');
  expect(rows().sort()).toEqual(['1111', 'Half']);
  await act(async () => { setPrefs({ filters: {} }); });
  await act(async () => root.unmount());
  CRITERIA.store.set(null);
  setPrefs({ buySeen: [], hidden: DEFAULT_PREFS.hidden.slice() });
});
