/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// A click on a tab scrolls the box that really scrolls to the part, one gutter under what stays over the page
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Page } from '../app/pages';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1242/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

async function click(flow: boolean, first: Page = 'summary', reduce = true) {
  const { act, createElement: h, useRef } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { useChainScroll } = await import('./useChainScroll');
  window.matchMedia = ((q: string) => ({ matches: reduce && q.indexOf('reduce') >= 0, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  const tall = (el: HTMLElement | null, top: number, height: number) => { if (el) el.getBoundingClientRect = () => ({ top, height, bottom: top + height }) as DOMRect; };
  const visible: Page[] = ['summary', 'metrics'];
  function App({ page }: { page: Page }) {
    const box = useRef<HTMLDivElement>(null);
    const tabs = useRef<HTMLDivElement>(null);
    useChainScroll(box, tabs, flow, page, visible, false);
    return h('div', { 'data-page': flow ? 'flow' : 'fixed' }, h('div', { 'data-line-over': '' }, h('i', { ref: (e: HTMLElement | null) => tall(e, 0, 30) })),
      h('div', { ref: (e: HTMLDivElement | null) => { box.current = e; tall(e, flow ? 0 : 100, 500); }, 'data-scroll': '' }, h('div', { ref: (e: HTMLDivElement | null) => { tabs.current = e; tall(e, 100, 80); } }),
        h('main', { style: { paddingTop: '16px' } }, h('section', { 'data-chain': 'summary', ref: (e: HTMLElement | null) => tall(e, 200, 900) }), h('section', { 'data-chain': 'metrics', ref: (e: HTMLElement | null) => tall(e, 1100, 900) }))));
  }
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(h(App, { page: first })));
  if (first !== 'metrics') await act(async () => root.render(h(App, { page: 'metrics' })));
  const at = { page: document.querySelector('[data-page]')!.scrollTop, box: document.querySelector('[data-scroll]')!.scrollTop };
  await act(async () => root.unmount());
  return at;
}

test('on a phone the whole page box scrolls: the part stops one gutter under the line of the pages', async () => {
  expect(await click(true)).toEqual({ page: 1100 - 30 - 16, box: 0 });
});
test('on a wide screen the box of the cards scrolls: one gutter under the sticky tabs', async () => {
  expect(await click(false)).toEqual({ page: 0, box: 1100 - (100 + 80 + 16) });
});
test('an address the app opens on is stood on in the first draw, with no glide', async () => {
  expect(await click(true, 'metrics', false)).toEqual({ page: 1100 - 30 - 16, box: 0 });
});
