/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('a card glows only when a new data version changed its numbers', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Card } = await import('./Card');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const draw = (key: string, version: string) => act(async () => { root.render(<Card titleHint="h" id="movers" title="Movers" pulse={{ key, version }}><p>rows</p></Card>); });
  const frame = () => act(async () => { await new Promise((r) => setTimeout(r, 40)); });
  const glow = () => document.querySelector('[data-card="movers"]')!.getAttribute('data-pulse');
  await draw('a', 'v1');
  await frame();
  expect(glow()).toBeNull(); // the first draw
  await draw('b', 'v1');
  await frame();
  expect(glow()).toBeNull(); // a filter switched: same data version
  await draw('b', 'v2');
  await frame();
  expect(glow()).toBeNull(); // new data, same numbers
  await draw('c', 'v3');
  await frame();
  expect(glow()).toBe('on'); // new data, new numbers
  await act(async () => { root.unmount(); });
});
