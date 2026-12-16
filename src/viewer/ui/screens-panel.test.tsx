/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// 🔍 Screens (owner 2026-12-14): the button slides its panel down and up again, Esc and ✕ close it, a press on the
// button itself is its toggle and not a press away
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('🔍 opens and closes the Screens panel', async () => {
  const { act, useState } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ScreensButton } = await import('./IconButtons');
  const { ScreensPanel } = await import('./ScreensPanel');
  const { prefs, setPrefs } = await import('../app/prefs');
  const { flatFilters } = await import('../app/screens');
  // as App draws them: the button on the page (in the scrolling box), the panel under it
  const Both = () => {
    const [open, setOpen] = useState(false);
    return <div data-scroll><ScreensButton open={open} onToggle={() => setOpen(!open)} /><ScreensPanel open={open} onClose={() => setOpen(false)} /></div>;
  };
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<Both />); });
  const button = () => document.querySelector<HTMLButtonElement>('[data-panel-button="screens"]')!;
  const panel = () => document.getElementById('screens-wrap')!;
  // a press as the browser sends it: pointerdown on the target, a draw, then the click
  const press = async (el: Element) => {
    await act(async () => { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
    await act(async () => { (el as HTMLElement).click(); });
  };
  expect(button().getAttribute('aria-expanded')).toBe('false');
  expect(panel().classList.contains('open')).toBe(false);
  await press(button());
  expect(button().getAttribute('aria-expanded')).toBe('true');
  expect(panel().classList.contains('open')).toBe(true);
  expect(button().title).toBe('Hide screens');
  // the head has the title and ✕ only: Funds and Stocks moved to the Positions head card (owner 2026-12-16)
  expect(panel().querySelector('[data-pair="kind"]')).toBeNull();
  expect(panel().querySelector('[data-panel-end]')).toBeNull();
  expect(panel().querySelector('[aria-label="Close"]')).not.toBeNull();
  // 🔍 again closes it (the press on the button is not taken as a press away that would close and reopen it)
  await press(button());
  expect(panel().classList.contains('open')).toBe(false);
  // Esc closes it
  await press(button());
  expect(panel().classList.contains('open')).toBe(true);
  await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  expect(panel().classList.contains('open')).toBe(false);
  // DRIPs (owner 2026-12-14): one press sets the Positions view and closes the panel
  setPrefs({ tab: 'summary', search: 'x', filters: { beta: '>1' }, sort: { key: 'marketCap', dir: -1 }, hidden: ['dripAdj', 'dripAdjUsd', 'drip', 'dripUsd', 'dividendAmount', 'beta'] });
  await press(button());
  expect(panel().classList.contains('open')).toBe(true);
  await press(document.querySelector('[data-apply="drips"]')!);
  expect(panel().classList.contains('open')).toBe(false);
  const p = prefs.get();
  expect([p.tab, p.search, p.filters, p.sort, p.hidden]).toEqual(['positions', '', { dividendAmount: '>0', dripAdjUsd: '>0' }, { key: 'dripAdjUsd', dir: 1 }, ['drip', 'dripUsd', 'dividendAmount', 'beta']]);
  // the editor (owner 2026-12-14): open the details, change a filter, see Save as and Reset, Save as keeps an own screen, Reset drops the edit
  const type = async (el: HTMLInputElement, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  await press(button());
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="drips"] [aria-expanded]')!.click(); });
  expect(document.querySelector('[data-screen="drips"] [data-save-as]')).toBeNull();
  await type(document.querySelector<HTMLInputElement>('[data-filter="dripAdjUsd"] input')!, '>5');
  expect(flatFilters(prefs.get().screenDrafts.drips!.tree)!.dripAdjUsd).toBe('>5');
  expect(document.querySelector('[data-screen="drips"] [data-save-as]')).not.toBeNull();
  expect(document.querySelector('[data-apply="drips"]')!.getAttribute('aria-label')).toBe('Apply'); // Positions still shows the old values
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="drips"] [data-reset]')!.click(); });
  expect(prefs.get().screenDrafts).toEqual({});
  await type(document.querySelector<HTMLInputElement>('[data-filter="dripAdjUsd"] input')!, '>5');
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="drips"] [data-save-as]')!.click(); });
  await type(document.querySelector<HTMLInputElement>('[aria-label="Screen name"]')!, 'Big DRIPs');
  await act(async () => { Array.from(document.querySelectorAll<HTMLButtonElement>('[data-screen="drips"] [data-screen-actions] button')).find((b) => b.textContent === 'Save')!.click(); });
  expect(prefs.get().screensOwn.map((o) => [o.id, o.name, flatFilters(o.def.tree)!.dripAdjUsd])).toEqual([['own-1', 'Big DRIPs', '>5']]);
  expect(prefs.get().screenDrafts).toEqual({}); // the edit left DRIPs, which is as in code again
  expect(document.querySelector('[data-screen="own-1"]')).not.toBeNull();
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="own-1"] [aria-expanded]')!.click(); });
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="own-1"] [data-delete]')!.click(); });
  expect(prefs.get().screensOwn).toEqual([]);
  setPrefs({ tab: 'summary', search: '', filters: {}, hidden: [], screensOwn: [], screenDrafts: {} });
  await act(async () => root.unmount());
});

// ---- screens as trees (plan composable-screener, step 1); every symbol and number is made up ----

const setup = async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ScreensPanel } = await import('./ScreensPanel');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<ScreensPanel open onClose={() => {}} />); });
  const press = async (el: Element) => {
    await act(async () => { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
    await act(async () => { (el as HTMLElement).click(); });
  };
  const expand = async (id: string) => { await act(async () => { document.querySelector<HTMLButtonElement>(`[data-screen="${id}"] [aria-expanded]`)!.click(); }); };
  return { act, root, press, expand };
};

test('No Dividends Trap: the dividend goes to the header filter, the negated group to screenTree; its row shows the formula, no filter rows', async () => {
  const { prefs, setPrefs } = await import('../app/prefs');
  const { columnLabel } = await import('./position-cols');
  setPrefs({ tab: 'summary', search: '', filters: {}, screenTree: null, positionsOf: 'all', screensOwn: [], screenDrafts: {} });
  const { act, root, press, expand } = await setup();
  await expand('no-trap');
  const row = document.querySelector('[data-screen="no-trap"]')!;
  expect(row.querySelector('[data-formula]')!.textContent).toBe(`${columnLabel('dividendAmount')} >0 AND !(${columnLabel('distRate')} >8 AND ${columnLabel('totalGlPct')} <-10)`);
  expect(row.querySelector('[data-filter]')).toBeNull();
  expect(row.querySelector('[data-matches]')!.textContent).toBe('Matches: open Positions to count');
  await press(document.querySelector('[data-apply="no-trap"]')!);
  expect(prefs.get().filters).toEqual({ dividendAmount: '>0' });
  expect(prefs.get().screenTree).not.toBeNull();
  setPrefs({ tab: 'summary', search: '', filters: {}, screenTree: null, hidden: [], screensOwn: [], screenDrafts: {} });
  await act(async () => root.unmount());
});

test('the screener keeps no kind: applying a screen leaves the Funds and Stocks of the Positions head card as they are', async () => {
  const { prefs, setPrefs } = await import('../app/prefs');
  setPrefs({ tab: 'summary', search: '', filters: {}, screenTree: null, positionsOf: 'stock', screensOwn: [], screenDrafts: {} });
  const { act, root, press } = await setup();
  await press(document.querySelector('[data-apply="drips"]')!);
  expect(prefs.get().positionsOf).toBe('stock');
  expect('screenKind' in prefs.get()).toBe(false);
  setPrefs({ tab: 'summary', search: '', filters: {}, screenTree: null, hidden: [], positionsOf: 'all', screensOwn: [], screenDrafts: {} });
  await act(async () => root.unmount());
});

test('the counter of a screen follows the Funds and Stocks of the Positions head card at once', async () => {
  const { prefs, setPrefs } = await import('../app/prefs');
  const { screenUniverse } = await import('../app/screen-universe');
  const { columnRule } = await import('../app/screen-predicates');
  const { positionColumn } = await import('../app/position-columns');
  const { columnTypes } = await import('../../shared/typed-columns');
  type Position = import('../../shared/model').Position;
  const P = (symbol: string, securityType: string, dividendAmount: number, distRate: number): Position =>
    ({ account: 'T0000001', kind: 'position', symbol, description: `${symbol} DEMO`, quantity: 1, currentValue: 100, securityType, fields: { dividend_amount: dividendAmount }, distRate });
  const rows = [P('S1', 'Equity', 1, 9), P('S2', 'Equity', 1, 3), P('S3', 'Equity', 0, 9), P('S4', 'Equity', 0, 3), P('F1', 'Exchange Traded', 1, 9), P('F2', 'Mutual Fund', 0, 3)];
  const typed = ['dividendAmount', 'distRate'].map((k) => positionColumn(k));
  screenUniverse.set({ rows, typed, types: columnTypes(typed, rows, {}).types });
  const tree = { id: 'n0', kind: 'group' as const, combinator: 'OR' as const, children: [columnRule('n1', 'dividendAmount', '>0'), columnRule('n2', 'distRate', '>8')] };
  setPrefs({ positionsOf: 'stock', screensOwn: [{ id: 'own-1', name: 'A', def: { tree, sort: null, show: [] } }], screenDrafts: {} });
  const { act, root, expand } = await setup();
  await expand('own-1');
  const count = () => document.querySelector('[data-screen="own-1"] [data-count]')!.textContent;
  expect(count()).toBe('Matches: 3 / 4');
  await act(async () => { setPrefs({ positionsOf: 'all' }); });
  expect(count()).toBe('Matches: 4 / 6');
  await act(async () => { setPrefs({ positionsOf: 'fund' }); });
  expect(count()).toBe('Matches: 1 / 2');
  expect(prefs.get().screensOwn.length).toBe(1);
  screenUniverse.set(null);
  setPrefs({ positionsOf: 'all', screensOwn: [], screenDrafts: {} });
  await act(async () => root.unmount());
});
