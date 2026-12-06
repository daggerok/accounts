/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The script update message under 👀 (owner 2026-12-05): shown while the installed script is older than the one the
// page serves, with no ✕, gone once the page sees the new version; the 🔔 popups start below it
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('an older installed script gets a message that stays until the new one is on the page', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ScriptUpdateBubble } = await import('./ScriptUpdateBubble');
  document.body.innerHTML = '<div id="box" style="position:relative"><button data-watch="off">eyes</button><div id="root"></div></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<ScriptUpdateBubble installed="0.1.101" served="0.1.102" />); });
  const bubble = document.querySelector('[data-script-update]')!;
  expect(bubble.getAttribute('data-script-update')).toBe('0.1.102');
  expect(bubble.textContent).toContain('0.1.101');
  expect(bubble.querySelector('a[data-update-hint]')!.getAttribute('href')).toBe('./accounts-sync.user.js');
  expect(bubble.querySelector('button')).toBeNull(); // no ✕: it stays until the script is installed
  // the same version, a newer one, or no script yet: nothing
  for (const installed of ['0.1.102', '0.1.103', null]) {
    await act(async () => { root.render(<ScriptUpdateBubble installed={installed} served="0.1.102" />); });
    expect(document.querySelector('[data-script-update]')).toBeNull();
  }
  // the 🔔 popups follow the offset the bubble leaves on the navbar box
  const { Notices } = await import('./Notices');
  const { notices } = await import('../app/data');
  await act(async () => { root.render(<><ScriptUpdateBubble installed="0.1.101" served="0.1.102" /><Notices /></>); });
  await act(async () => { notices.set([{ at: 1, level: 'ok', text: 'x', words: [{ key: 'Positions' }] }]); });
  const stack = document.querySelector<HTMLElement>('[data-notices]');
  if (stack && stack.getAttribute('data-notices-at')?.startsWith('top')) expect(stack.style.top).toBe('var(--notices-top, 0px)');
  await act(async () => { notices.set([]); root.unmount(); }); // the store is shared with the other tests
});
