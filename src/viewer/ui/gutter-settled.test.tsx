/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// A window's bars are measured while it still grows from its card (a transform no observer sees); when the opening ends
// Zoom says so (ZOOM_SETTLED) and the bars stand where the box stays (owner 2026-12-18: the Contributions bars hung in the
// middle of the window). happy-dom lays nothing out, so the sizes are faked
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => { GlobalRegistrator.register({ url: 'http://localhost:1237/' }); (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
afterAll(() => GlobalRegistrator.unregister());

test('the bars measure again when the window has finished opening', async () => {
  const { act, createRef } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { GutterScrollbars } = await import('./GutterScrollbars');
  const { ZOOM_SETTLED } = await import('../app/gutter-bars');
  const rect = (left: number, t: number, right: number, bottom: number) => () => ({ left, top: t, right, bottom, width: right - left, height: bottom - t, x: left, y: t, toJSON: () => ({}) }) as DOMRect;
  document.body.innerHTML = '<div id="root"><div class="card" id="card"><div id="box"></div></div></div>';
  const box = document.getElementById('box')!;
  const card = document.getElementById('card')!;
  Object.defineProperty(box, 'scrollHeight', { value: 2000, configurable: true });
  Object.defineProperty(box, 'clientHeight', { value: 500, configurable: true });
  Object.defineProperty(document.documentElement, 'clientWidth', { value: 1000, configurable: true });
  // while it grows: a small card at the left
  box.getBoundingClientRect = rect(100, 100, 300, 400);
  card.getBoundingClientRect = rect(80, 80, 320, 420);
  const ref = createRef<HTMLElement>();
  (ref as { current: HTMLElement | null }).current = box;
  const mount = document.createElement('div');
  document.body.appendChild(mount);
  const root = createRoot(mount);
  await act(async () => root.render(<GutterScrollbars box={ref} />));
  const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 60)); });
  await wait();
  const left = () => parseFloat(document.querySelector<HTMLElement>('.gutter-bar[data-side="v"]')!.style.left);
  const before = left();
  // opened: the window fills the page
  box.getBoundingClientRect = rect(40, 60, 960, 760);
  card.getBoundingClientRect = rect(24, 24, 976, 800);
  await act(async () => { document.dispatchEvent(new Event(ZOOM_SETTLED)); });
  await wait();
  const after = left();
  expect(after).not.toBe(before);
  expect(after + 6).toBeCloseTo((976 + 1000) / 2, 0);
  await act(async () => root.unmount());
});
