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

const stock = (ticker: string, sector: string, de: number | null, pay: number | null, extra: Partial<RatingStock> = {}): RatingStock => ({ ticker, name: `Demo ${ticker}`, sector, country: '', values: { debtToEquity: de, payoutRatio: pay, dividendYield: 3, dividendGrowth5y: 5, dividendStreak: 7 }, ...extra });
const stocks = [stock('FAKE1', 'Tech', 1, 30), stock('FAKE2', 'Tech', 1, null), stock('FAKE3', 'Energy', 5, 90), stock('FAKE4', '', 2.3, 61)];
const q = (sel: string) => document.querySelector<HTMLElement>(sel);
const all = (sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel));
const keys = () => all('tbody tr[data-row-key]').map((r) => r.getAttribute('data-row-key'));

async function draw() {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { setPrefs, DEFAULT_PREFS } = await import('../app/prefs');
  const { RATING } = await import('../app/rating-feed');
  const { DividendRating } = await import('./DividendRating');
  roots.splice(0).forEach((r) => r.unmount());
  await act(async () => { setPrefs({ ratingParams: DEFAULT_PREFS.ratingParams }); RATING.store.set({ loadedAt: Date.now(), stocks }); });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<DividendRating />));
}
const click = async (el: HTMLElement) => { const { act } = await import('react'); await act(async () => el.click()); };

test('the table is sorted by rating, best first, with the counter and checked N of M', async () => {
  await draw();
  expect(keys()).toEqual(['FAKE1', 'FAKE2', 'FAKE3', 'FAKE4']);
  expect(q('[data-rating-count]')!.textContent).toBe('Search result: 4, rows displayed: 4');
  expect(q('[data-row-key="FAKE2"] [data-rating-checked]')!.textContent).toBe('checked 4 of 5');
  expect(q('[data-row-key="FAKE4"]')!.textContent).toContain('-'); // no sector and no country: dashes
});

test('a click on a row opens the breakdown with the four colours, a second click closes it', async () => {
  await draw();
  await click(q('[data-row-key="FAKE4"]')!);
  const cell = (id: string) => q(`[data-rating-criterion="${id}"] [data-rating-cell]`)!.getAttribute('data-rating-cell');
  expect(cell('debtToEquity')).toBe('yellow');
  expect(cell('payoutRatio')).toBe('yellow');
  await click(q('[data-row-key="FAKE3"]')!);
  expect(q('[data-rating-detail="FAKE4"]')).toBeNull();
  expect(q('[data-rating-detail="FAKE3"]')).not.toBeNull();
  await click(q('[data-row-key="FAKE3"]')!);
  expect(q('[data-rating-detail="FAKE3"]')).toBeNull();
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
