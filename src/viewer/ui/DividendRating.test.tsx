/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The tool Top dividend stocks by rating on made-up stocks (Demo names, FAKE tickers): the table, the counter, the filters, the breakdown, a threshold change
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { RatingStock } from '../app/dividend-rating';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1241/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
const roots: Array<{ unmount: () => void }> = [];
afterAll(async () => {
  const { act } = await import('react');
  await act(async () => { roots.forEach((r) => r.unmount()); });
  GlobalRegistrator.unregister();
});

const stock = (ticker: string, sector: string, de: number | null, pay: number | null, extra: Partial<RatingStock> = {}): RatingStock => ({ ticker, name: `Demo ${ticker}`, sector, values: { debtToEquity: de, payoutRatio: pay, dividendYield: 3, dividendGrowth5y: 5, dividendStreak: 7 }, ...extra });
const stocks = [stock('FAKE1', 'Tech', 1, 30), stock('FAKE2', 'Tech', 1, null), stock('FAKE3', 'Energy', 5, 90), stock('FAKE4', '', 2.3, 61)];
const q = (sel: string) => document.querySelector<HTMLElement>(sel);
const all = (sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel));
const keys = () => Array.from(document.querySelectorAll('[data-rating-list] > tbody > tr[data-row-key]')).map((r) => r.getAttribute('data-row-key'));

async function draw() {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { setPrefs, DEFAULT_PREFS } = await import('../app/prefs');
  const { RATING } = await import('../app/rating-feed');
  const { DividendRating } = await import('./DividendRating');
  roots.splice(0).forEach((r) => r.unmount());
  await act(async () => { setPrefs({ ratingParams: DEFAULT_PREFS.ratingParams, allocTab: {}, tables: {} }); RATING.store.set({ loadedAt: Date.now(), stocks }); });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<DividendRating />));
}
const folded = async () => { const { act } = await import('react'); const { FOLD_MS } = await import('./FoldRow'); await act(async () => { await new Promise((r) => setTimeout(r, FOLD_MS + 50)); }); };
const click = async (el: HTMLElement) => { const { act } = await import('react'); await act(async () => el.click()); };

test('the table is sorted by rating, best first, with the counter and checked N of M', async () => {
  await draw();
  expect(keys()).toEqual(['FAKE1', 'FAKE2', 'FAKE3', 'FAKE4']);
  expect(q('[data-rating-count]')!.textContent).toBe('Search result: 4, rows displayed: 4');
  expect(q('[data-row-key="FAKE2"] [data-rating-checked]')!.textContent).toBe('checked 4 of 5');
  expect(q('[data-row-key="FAKE4"]')!.textContent).toContain('-'); // no sector: a dash
});

test('a click on a row opens the breakdown with the four colours, a second click closes it', async () => {
  await draw();
  await click(q('[data-row-key="FAKE4"]')!);
  const cell = (id: string) => q(`[data-rating-breakdown] [data-row-key="${id}"] [data-rating-cell]`)!.getAttribute('data-rating-cell');
  expect(cell('debtToEquity')).toBe('yellow');
  expect(cell('payoutRatio')).toBe('yellow');
  await click(q('[data-row-key="FAKE3"]')!);
  // the old one folds up while the new one slides down, then it is gone
  const state = (id: string) => q(`[data-fold-row="${id}"]`)?.getAttribute('data-open') ?? null;
  expect([state('FAKE4'), state('FAKE3')]).toEqual(['no', 'yes']);
  expect(q('[data-fold-row="FAKE3"] .slide-wrap')!.className).toContain('open');
  expect(q('[data-fold-row="FAKE4"] .slide-wrap')!.className.split(' ')).not.toContain('open');
  await folded();
  expect([state('FAKE4'), state('FAKE3')]).toEqual([null, 'yes']);
  await click(q('[data-row-key="FAKE3"]')!);
  expect(state('FAKE3')).toBe('no');
  await folded();
  expect(state('FAKE3')).toBeNull();
});

test('the sector filter and the search narrow the rows and the counter', async () => {
  const { act } = await import('react');
  await draw();
  const sel = q('[data-rating-sector]') as unknown as HTMLSelectElement;
  await act(async () => { sel.value = 'Tech'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(keys()).toEqual(['FAKE1', 'FAKE2']);
  expect(q('[data-rating-count]')!.textContent).toBe('Search result: 2, rows displayed: 2');
});

test('a changed border changes the rating', async () => {
  const { act } = await import('react');
  await draw();
  expect(q('[data-row-key="FAKE3"] [data-rating-cell="rating"]')!.textContent).toBe('60');
  const box = q('[data-rating-border="debtToEquity"]') as unknown as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  await act(async () => { setter.call(box, '6'); box.dispatchEvent(new Event('input', { bubbles: true })); });
  expect(q('[data-row-key="FAKE3"] [data-rating-cell="rating"]')!.textContent).toBe('80');
});

test('a changed badge cut recolours the rating badge', async () => {
  const { act } = await import('react');
  await draw();
  const badge = () => q('[data-row-key="FAKE3"] [data-rating-cell="rating"]')!;
  expect(badge().getAttribute('title')).toBe('Meets'); // 60 is light green by the default cut of 50
  const box = q('[data-rating-border="toneLight"]') as unknown as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  await act(async () => { setter.call(box, '70'); box.dispatchEvent(new Event('input', { bubbles: true })); });
  expect(badge().getAttribute('title')).toBe('Almost meets'); // below 70 and from 30: yellow
});

test('the 🔍 panel of the page holds the same Thresholds as the card, both edit the same numbers', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  await draw();
  const host = document.createElement('div');
  document.body.appendChild(host);
  const { ScreensPanel } = await import('./ScreensPanel');
  const panel = createRoot(host);
  roots.push(panel);
  await act(async () => panel.render(<ScreensPanel open rating onClose={() => undefined} />));
  const boxes = (scope: ParentNode) => Array.from(scope.querySelectorAll('[data-rating-border]')).map((b) => b.getAttribute('data-rating-border'));
  expect(boxes(host).length).toBeGreaterThan(0);
  expect(boxes(host)).toEqual(boxes(q('#root')!));
  const box = host.querySelector('[data-rating-border="debtToEquity"]') as unknown as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  await act(async () => { setter.call(box, '6'); box.dispatchEvent(new Event('input', { bubbles: true })); });
  expect((q('#root [data-rating-border="debtToEquity"]') as unknown as HTMLInputElement).value).toBe('6');
  expect(q('[data-row-key="FAKE3"] [data-rating-cell="rating"]')!.textContent).toBe('80');
});

test('the table and the criteria have the head of every table: a sort and a filter a column, kept in the saved choices with the sector', async () => {
  const { act } = await import('react');
  const { prefs } = await import('../app/prefs');
  await draw();
  expect(Array.from(document.querySelectorAll('[data-rating-list] > thead [data-filter]')).map((f) => f.getAttribute('data-filter'))).toEqual(['company', 'sector', 'rating', 'dividendYield', 'dividendGrowth5y', 'dividendStreak']);
  await click(q('[data-rating-list] [data-sort="rating"]')!); // the best first turns around
  expect(keys()).toEqual(['FAKE3', 'FAKE4', 'FAKE2', 'FAKE1']);
  const type = async (el: HTMLInputElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => { setter.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); });
    await act(async () => { el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
  };
  await type(q('[data-rating-list] [data-filter="company"]') as unknown as HTMLInputElement, 'fake1');
  expect(keys()).toEqual(['FAKE1']);
  expect(q('[data-rating-count]')!.textContent).toBe('Search result: 1, rows displayed: 1');
  expect(prefs.get().tables.rating).toEqual({ sort: { key: 'rating', dir: 1 }, filters: { company: 'fake1' }, types: {} });
  await click(q('[data-row-key="FAKE1"]')!);
  const criteria = () => document.querySelectorAll('[data-rating-breakdown] tbody tr[data-row-key]').length;
  const all = criteria();
  await type(q('[data-rating-breakdown] [data-filter="result"]') as unknown as HTMLInputElement, 'does not');
  expect(criteria()).toBeLessThan(all);
  expect(q('[data-fold-row="FAKE1"]')!.getAttribute('data-open')).toBe('yes'); // a click in the details does not close the row
});
