/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The phone navbar (owner 2026-12-04: Settings opened from the menu had no other way to close on a phone): ✕ of the
// menu folds the buttons and closes the open Settings panel with them
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/', width: 390, height: 844 });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  (Element.prototype as unknown as { animate?: unknown }).animate = undefined;
});
afterAll(() => GlobalRegistrator.unregister());

test('at 390 px ✕ of the menu closes an open Settings panel and folds the buttons', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { App } = await import('./App');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await (await import('./lazyPages')).loadPages(); // the pages are chunks of their own (review PERF1)
  await act(async () => root.render(<App />));
  const toggle = () => document.querySelector<HTMLElement>('[data-menu-toggle]')!;
  const settings = () => document.querySelector<HTMLElement>('[data-panel-button="settings"]')!;
  const buttons = () => document.getElementById('nav-buttons')!;
  expect(buttons().hasAttribute('inert')).toBe(true);
  await act(async () => toggle().click());
  expect(toggle().getAttribute('aria-expanded')).toBe('true');
  expect(buttons().hasAttribute('inert')).toBe(false);
  if (settings().getAttribute('aria-expanded') !== 'true') await act(async () => settings().click());
  expect(settings().getAttribute('aria-expanded')).toBe('true');
  await act(async () => toggle().click());
  expect(settings().getAttribute('aria-expanded')).toBe('false');
  expect(document.getElementById('settings-wrap')!.hasAttribute('inert')).toBe(true);
  expect(buttons().hasAttribute('inert')).toBe(true);
  await act(async () => root.unmount());
});
