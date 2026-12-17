/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// A shared screen (plan composable-screener, step 5): first in the list as Shared, Dismiss drops it, Save as keeps it; Import
// of a text that is no screen shows one line and changes nothing
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('a shared screen is the first row, Dismiss drops it, Save as keeps it', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ScreensPanel } = await import('./ScreensPanel');
  const { prefs, setPrefs } = await import('../app/prefs');
  const { NO_TRAP_DEF, sharedPatch } = await import('../app/screens');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<div data-scroll><ScreensPanel open onClose={() => {}} /></div>); });
  const rows = () => Array.from(document.querySelectorAll('[aria-label="Screens"] > li'));
  const before = rows().length;
  await act(async () => { setPrefs(sharedPatch(prefs.get().screenDrafts, { name: 'Demo', def: NO_TRAP_DEF })); });
  expect(rows().length).toBe(before + 1);
  expect(rows()[0]!.textContent).toContain('Shared: Demo');
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-expand="shared"]')!.click(); });
  expect(document.querySelector('[data-screen-share] [data-share-url]')).not.toBeNull();
  expect(document.querySelectorAll('[data-dismiss]').length).toBe(1);
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-dismiss]')!.click(); });
  expect(prefs.get().screenShared).toBeNull();
  expect(rows().length).toBe(before);
  // Save as keeps it as an own screen and the shared row goes
  await act(async () => { setPrefs(sharedPatch(prefs.get().screenDrafts, { name: 'Demo', def: NO_TRAP_DEF })); });
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-expand="shared"]')!.click(); });
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-save-as]')!.click(); });
  const input = document.querySelector<HTMLInputElement>('input[aria-label="Screen name"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Demo kept');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => { Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === 'Save')!.click(); });
  expect(prefs.get().screenShared).toBeNull();
  expect(prefs.get().screensOwn.map((o) => o.name)).toEqual(['Demo kept']);
  expect(rows().length).toBe(before + 1); // the own one in place of the shared one
  // the prefs live as long as the test process: leave them as they were for the next file
  await act(async () => { setPrefs({ screensOwn: [], screenDrafts: {}, screenShared: null }); });
  await act(async () => { root.unmount(); });
});

test('an unreadable import shows one line and keeps the list', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ScreenImport } = await import('./ScreenImport');
  let got = 0;
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<ScreenImport onImport={() => { got++; }} />); });
  Object.defineProperty(navigator, 'clipboard', { value: { readText: async () => '# README' }, configurable: true });
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-menu="screen-import"] button')!.click(); });
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-menu-item="paste"]')!.click(); });
  expect(document.querySelector('[data-import-error]')?.textContent).toBe('This is not a screen file');
  expect(got).toBe(0);
  await act(async () => { root.unmount(); });
});
