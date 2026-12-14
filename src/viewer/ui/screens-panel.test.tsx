/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// 🔍 Screens (owner 2026-12-14): the button slides its panel down and up again, Esc and ✕ close it, a press on the
// button itself is its toggle and not a press away; Funds and Stocks are both on by default and saved
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('🔍 opens and closes the Screens panel; Funds and Stocks both on by default, one switched off is kept', async () => {
  const { act, useState } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ScreensButton } = await import('./IconButtons');
  const { ScreensPanel } = await import('./ScreensPanel');
  const { prefs, setPrefs } = await import('../app/prefs');
  setPrefs({ screensOf: 'all' });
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
  // the pills of the Summary cards, both on
  const pills = () => Array.from(panel().querySelectorAll<HTMLButtonElement>('[data-pair="kind"] button'));
  expect(pills().map((b) => `${b.textContent}:${b.getAttribute('aria-pressed')}`)).toEqual(['Funds:true', 'Stocks:true']);
  await act(async () => { pills()[0]!.click(); });
  expect(prefs.get().screensOf).toBe('stock');
  expect(pills().map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
  // 🔍 again closes it (the press on the button is not taken as a press away that would close and reopen it)
  await press(button());
  expect(panel().classList.contains('open')).toBe(false);
  // Esc closes it
  await press(button());
  expect(panel().classList.contains('open')).toBe(true);
  await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  expect(panel().classList.contains('open')).toBe(false);
  // the choice stays after closing
  expect(prefs.get().screensOf).toBe('stock');
  // DRIPs (owner 2026-12-14): one press sets the Positions view and closes the panel
  setPrefs({ tab: 'summary', search: 'x', filters: { beta: '>1' }, sort: { key: 'marketCap', dir: -1 }, hidden: ['drip', 'dripUsd', 'dividendAmount', 'beta'] });
  await press(button());
  expect(panel().classList.contains('open')).toBe(true);
  await press(document.querySelector('[data-apply="drips"]')!);
  expect(panel().classList.contains('open')).toBe(false);
  const p = prefs.get();
  expect([p.tab, p.search, p.filters, p.sort, p.hidden]).toEqual(['positions', '', { dividendAmount: '>0', dripUsd: '>0' }, { key: 'dripUsd', dir: 1 }, ['beta']]);
  setPrefs({ screensOf: 'all', tab: 'summary', search: '', filters: {}, hidden: [] });
  await act(async () => root.unmount());
});
