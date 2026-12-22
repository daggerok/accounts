/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The blank screen under the footer (owner 2026-12-21): the sr-only words of the cards are absolute, and a scrolling box
// that is not positioned lets them stretch the document, so the window scrolled past the footer and lost the tabs
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/', width: 1280, height: 800 });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  (Element.prototype as unknown as { animate?: unknown }).animate = undefined;
});
afterAll(() => GlobalRegistrator.unregister());

test('the box the pages scroll in is positioned, so nothing absolute inside it reaches the document', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { App } = await import('./App');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await (await import('./lazyPages')).loadPages();
  await act(async () => root.render(<App />));
  expect(document.querySelector('[data-scroll]')!.classList.contains('relative')).toBe(true);
  await act(async () => root.unmount());
});
