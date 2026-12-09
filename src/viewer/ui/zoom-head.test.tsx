/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The head of a `flow` window (ui/Zoom.tsx, the Fundamentals window, owner 2026-12-09): from sm up three columns, the
// title with the smaller name, the tools in the centre, ✕; on a phone ✕ on the title's line and the tools under it
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost/' });
  (Element.prototype as { animate?: unknown }).animate = undefined;
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('a flow head: title with name, tools, ✕ in that order, three columns from sm, the phone and the sm orders on them', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Zoom } = await import('./Zoom');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const draw = (flow: boolean, sub: string) => root.render(
    <Zoom open title="Fundamentals of ZZZQ" heading={<a>ZZZQ ↗</a>} flow={flow} sub={sub} side={173} tools={<button id="tool" />} onClose={() => undefined}>
      <div />
    </Zoom>,
  );
  await act(async () => draw(true, 'Made Up Markets, Inc.'));
  const head = document.querySelector<HTMLElement>('[data-zoom-head]')!;
  const kids = Array.from(head.children) as HTMLElement[];
  expect(kids.map((k) => k.tagName)).toEqual(['SPAN', 'SPAN', 'BUTTON']);
  expect(kids[0]!.hasAttribute('data-zoom-title')).toBe(true);
  expect(Array.from(kids[0]!.children).map((k) => k.tagName)).toEqual(['H2', 'SPAN']);
  expect(kids[1]!.hasAttribute('data-zoom-tools')).toBe(true);
  const sub = document.querySelector<HTMLElement>('[data-zoom-sub]')!;
  expect(kids[0]!.lastElementChild).toBe(sub);
  expect(sub.textContent).toBe('Made Up Markets, Inc.');
  expect(sub.getAttribute('title')).toBe('Made Up Markets, Inc.');
  expect(head.className).toContain('sm:grid');
  expect(head.className).not.toContain('sm:flex-nowrap');
  expect(head.style.getPropertyValue('--zoom-side')).toBe('173px');
  const tools = document.querySelector<HTMLElement>('[data-zoom-tools]')!;
  for (const c of ['order-3', 'sm:order-2', 'flex-nowrap', 'justify-center']) expect(tools.className).toContain(c);
  expect(tools.className.split(' ')).not.toContain('flex-wrap');
  const close = kids[2]!;
  expect(close.className).toContain('order-2');
  expect(close.className).toContain('sm:order-3');
  await act(async () => draw(true, ''));
  expect(document.querySelector('[data-zoom-sub]')).toBeNull();
  await act(async () => draw(false, 'Made Up Markets, Inc.'));
  const plain = document.querySelector<HTMLElement>('[data-zoom-head]')!;
  expect(Array.from(plain.children).map((k) => k.tagName)).toEqual(['H2', 'SPAN', 'BUTTON']);
  expect(plain.className).not.toContain('sm:grid');
  const plainTools = document.querySelector<HTMLElement>('[data-zoom-tools]')!;
  expect(plainTools.className).toContain('flex-wrap');
  expect(plainTools.className).toContain('justify-end');
  await act(async () => root.unmount());
});

test('a flow head with `end`: it stands before ✕ in one box at the far end, none without it', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Zoom } = await import('./Zoom');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const draw = (end: boolean) => root.render(
    <Zoom open title="Fundamentals of ZZZQ" flow sub="Made Up" side={173} tools={<button id="tool" />} end={end ? <i data-x /> : undefined} onClose={() => undefined}>
      <div />
    </Zoom>,
  );
  await act(async () => draw(true));
  const box = document.querySelector('[data-zoom-end]')!;
  expect(Array.from(box.children).map((c) => c.tagName)).toEqual(['I', 'BUTTON']);
  expect(box.lastElementChild!.getAttribute('aria-label')).toBe('Close');
  await act(async () => draw(false));
  expect(document.querySelector('[data-zoom-end]')).toBeNull();
  expect(document.querySelector('[data-zoom-head] > button[aria-label="Close"]')).not.toBeNull();
  await act(async () => root.unmount());
});
