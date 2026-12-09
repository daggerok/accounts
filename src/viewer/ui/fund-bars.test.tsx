/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Fundamentals window's bar (ui/FundScroll.tsx with GutterScrollbars virtual): none until the page says its scroll,
// the thumb at the top on the charts whatever the page kept, a press or a drag moves the window and the page, a held bar
// does not settle the window and the release does. happy-dom lays nothing out, so the sizes are faked
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('one bar for the charts and the page: hidden without page metrics, placed by both scrolls, dragged back', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { createStore } = await import('../../shared/store');
  const { FundScroll } = await import('./FundScroll');
  const page = createStore<{ top: number; height: number; clientHeight: number } | null>(null);
  const asked: number[] = [];
  const views: string[] = [];
  document.body.innerHTML = '<div id="root" class="card"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(
    <FundScroll view="chart" move={{ to: 'chart', why: 'pill', n: 0 }} open chart={<div />} page={<div />} boxRef={null}
      onView={(v) => { views.push(v); }} onNear={() => undefined} onRail={() => undefined} railLabel="F" railTitle="D"
      pageScroll={page} onPageScroll={(t) => { asked.push(t); }} />,
  ));
  const el = document.querySelector<HTMLElement>('[data-fund-scroller]')!;
  let top = 0;
  Object.defineProperty(el, 'scrollHeight', { value: 1600, configurable: true });
  Object.defineProperty(el, 'clientHeight', { value: 800, configurable: true });
  Object.defineProperty(el, 'scrollTop', { get: () => top, set: (v: number) => { top = v; el.dispatchEvent(new Event('scroll')); }, configurable: true });
  el.scrollTo = (() => undefined) as typeof el.scrollTo;
  const rect = (left: number, t: number, right: number, bottom: number) => () => ({ left, top: t, right, bottom, width: right - left, height: bottom - t, x: left, y: t, toJSON: () => ({}) }) as DOMRect;
  el.getBoundingClientRect = rect(40, 68, 984, 768);
  document.getElementById('root')!.getBoundingClientRect = rect(24, 0, 1000, 768);
  Object.defineProperty(document.documentElement, 'clientWidth', { value: 1024, configurable: true });
  const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 40)); });
  const bar = () => document.querySelector<HTMLElement>('.gutter-bar[data-side="v"]');
  const thumb = () => bar()!.querySelector<HTMLElement>('.gutter-thumb')!;
  const press = (type: string, y: number) => act(async () => { bar()!.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, clientY: y, clientX: 1012, pointerId: 1 })); });

  // 1 no page scroll known: no bar
  await act(async () => { el.dispatchEvent(new Event('scroll')); });
  await wait();
  expect(document.querySelector('.gutter-bar')).toBeNull();
  // 2 the page says its scroll: the bar lies in the right margin along the scroller
  await act(async () => { page.set({ top: 0, height: 4000, clientHeight: 800 }); });
  await wait();
  expect(bar()!.style.top).toBe('68px');
  expect(bar()!.style.height).toBe('700px');
  expect(bar()!.style.left).toBe('1006px');
  expect(parseFloat(thumb().style.height)).toBeCloseTo(116.667, 2);
  expect(thumb().style.top).toBe('0px');
  expect(bar()!.dataset.shown).toBeUndefined();
  expect(document.querySelector('.gutter-bar[data-side="l"]')).toBeNull();
  // 3 on the charts the page's scroll does not count
  await act(async () => { page.set({ top: 1000, height: 4000, clientHeight: 800 }); });
  await wait();
  expect(thumb().style.top).toBe('0px');
  // 4 a press on the middle of the track: the window passes to the page, the page is asked for its place, no settle while held
  await press('pointerdown', 418);
  await wait();
  expect(top).toBe(800);
  expect(asked).toEqual([1200]);
  expect(views).toEqual([]);
  expect(bar()!.dataset.shown).toBe('on');
  // 5 the page followed
  await act(async () => { page.set({ top: 1200, height: 4000, clientHeight: 800 }); });
  await wait();
  expect(parseFloat(thumb().style.top)).toBeCloseTo(291.667, 2);
  // 6 dragged back to the top of the track
  await press('pointermove', 68);
  await wait();
  expect(top).toBe(0);
  expect(asked).toEqual([1200, 0]);
  // 7 released on the charts: the view shown stays
  await press('pointerup', 68);
  expect(views).toEqual([]);
  // 8 pressed in the middle and released: the window settles on the page
  await press('pointerdown', 418);
  await press('pointerup', 418);
  expect(top).toBe(800);
  expect(views).toEqual(['page']);
  await act(async () => root.unmount());
});
