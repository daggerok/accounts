/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The one-line head of a `flow` window (ui/Zoom.tsx, the Fundamentals window, owner 2026-12-08): the title, the smaller
// name after it, the tools, ✕; from sm up one line that never wraps, on a phone ✕ on the title's line and the tools under it
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost/' });
  (Element.prototype as { animate?: unknown }).animate = undefined;
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('a flow head: title, name, tools, ✕ in that order, the phone and the sm orders on them', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Zoom } = await import('./Zoom');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const draw = (flow: boolean, sub: string) => root.render(
    <Zoom open title="Fundamentals of ZZZQ" heading={<a>ZZZQ ↗</a>} flow={flow} sub={sub} tools={<button id="tool" />} onClose={() => undefined}>
      <div />
    </Zoom>,
  );
  await act(async () => draw(true, 'Made Up Markets, Inc.'));
  const head = document.querySelector<HTMLElement>('[data-zoom-head]')!;
  const kids = Array.from(head.children) as HTMLElement[];
  expect(kids.map((k) => k.tagName)).toEqual(['H2', 'SPAN', 'SPAN', 'BUTTON']);
  expect(kids[1]!.hasAttribute('data-zoom-sub')).toBe(true);
  expect(kids[2]!.hasAttribute('data-zoom-tools')).toBe(true);
  const sub = document.querySelector<HTMLElement>('[data-zoom-sub]')!;
  expect(sub.textContent).toBe('Made Up Markets, Inc.');
  expect(sub.getAttribute('title')).toBe('Made Up Markets, Inc.');
  expect(head.className).toContain('sm:flex-nowrap');
  const tools = document.querySelector<HTMLElement>('[data-zoom-tools]')!;
  expect(tools.className).toContain('order-3');
  expect(tools.className).toContain('sm:order-2');
  const close = kids[3]!;
  expect(close.className).toContain('order-2');
  expect(close.className).toContain('sm:order-3');
  await act(async () => draw(true, ''));
  expect(document.querySelector('[data-zoom-sub]')).toBeNull();
  await act(async () => draw(false, 'Made Up Markets, Inc.'));
  expect(document.querySelector<HTMLElement>('[data-zoom-head]')!.className).not.toContain('sm:flex-nowrap');
  await act(async () => root.unmount());
});
