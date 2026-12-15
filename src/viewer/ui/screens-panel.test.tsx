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
  // Funds and Stocks stand on the right, right before ✕ (owner 2026-12-14: "must be located before X", "on the right side")
  const end = panel().querySelector('[data-panel-end]');
  expect(end?.querySelectorAll('button').length).toBeGreaterThan(0);
  expect(end?.nextElementSibling?.getAttribute('aria-label')).toBe('Close');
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
  expect(prefs.get().screenDrafts.drips!.filters.dripAdjUsd).toBe('>5');
  expect(document.querySelector('[data-screen="drips"] [data-save-as]')).not.toBeNull();
  expect(document.querySelector('[data-apply="drips"]')!.getAttribute('aria-label')).toBe('Apply'); // Positions still shows the old values
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="drips"] [data-reset]')!.click(); });
  expect(prefs.get().screenDrafts).toEqual({});
  await type(document.querySelector<HTMLInputElement>('[data-filter="dripAdjUsd"] input')!, '>5');
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="drips"] [data-save-as]')!.click(); });
  await type(document.querySelector<HTMLInputElement>('[aria-label="Screen name"]')!, 'Big DRIPs');
  await act(async () => { Array.from(document.querySelectorAll<HTMLButtonElement>('[data-screen="drips"] [data-screen-actions] button')).find((b) => b.textContent === 'Save')!.click(); });
  expect(prefs.get().screensOwn.map((o) => [o.id, o.name, o.def.filters.dripAdjUsd])).toEqual([['own-1', 'Big DRIPs', '>5']]);
  expect(prefs.get().screenDrafts).toEqual({}); // the edit left DRIPs, which is as in code again
  expect(document.querySelector('[data-screen="own-1"]')).not.toBeNull();
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="own-1"] [aria-expanded]')!.click(); });
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="own-1"] [data-delete]')!.click(); });
  expect(prefs.get().screensOwn).toEqual([]);
  setPrefs({ screensOf: 'all', tab: 'summary', search: '', filters: {}, hidden: [], screensOwn: [], screenDrafts: {} });
  await act(async () => root.unmount());
});
