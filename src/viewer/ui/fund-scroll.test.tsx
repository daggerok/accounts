/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Fundamentals window as one scroll (ui/FundScroll.tsx): the view not settled on is inert, the rail goes down to the
// page on a click (a wheel on it is the browser's scroll), the reader's scroll settles on a view when it ends, an asked view
// glides there, a pull past the end of the page lands on the chart at once (no animations here: FundScroll's path for a
// browser without Element.animate, put back after). happy-dom lays nothing out, so the scroller's size is faked
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

let animate: unknown;
beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const proto = Element.prototype as unknown as { animate?: unknown };
  animate = proto.animate;
  proto.animate = undefined;
});
afterAll(() => {
  (Element.prototype as unknown as { animate?: unknown }).animate = animate;
  GlobalRegistrator.unregister();
});

type View = 'chart' | 'page';
type Why = 'pill' | 'rail' | 'bottom';

test('the window scrolls from the charts to the page, settles on a view, glides to an asked one, lands on the chart from the end', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { FundScroll } = await import('./FundScroll');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  let rail = 0;
  const views: View[] = [];
  const nears: View[] = [];
  const draw = (view: View, move: { to: View; why: Why; n: number }) => (
    <FundScroll view={view} move={move} open chart={<div id="c" />} page={<div id="p" />} boxRef={null}
      onView={(v) => { views.push(v); }} onNear={(v) => { nears.push(v); }} onRail={() => { rail += 1; }}
      railLabel="Fundamentals" railTitle="Down to the fundamentals page" />
  );
  const section = (name: View) => document.querySelector<HTMLElement>(`[data-fund-view="${name}"]`)!;
  const railButton = () => document.querySelector<HTMLButtonElement>('[data-fund-rail]')!;
  // 1. on the chart
  await act(async () => root.render(draw('chart', { to: 'chart', why: 'pill', n: 0 })));
  expect(document.querySelector<HTMLElement>('[data-fund-scroll]')?.dataset.fundScroll).toBe('chart');
  expect(section('page').hasAttribute('inert')).toBe(true);
  expect(section('chart').hasAttribute('inert')).toBe(false);
  expect(section('chart').querySelector('#c')).not.toBeNull();
  expect(section('page').querySelector('#p')).not.toBeNull();
  expect(railButton().textContent).toBe('Fundamentals ↓');
  expect(railButton().getAttribute('aria-label')).toBe('Down to the fundamentals page');
  const el = document.querySelector<HTMLElement>('[data-fund-scroller]')!;
  let top = 0;
  const calls: ScrollToOptions[] = [];
  Object.defineProperty(el, 'scrollHeight', { value: 1600, configurable: true });
  Object.defineProperty(el, 'clientHeight', { value: 800, configurable: true });
  Object.defineProperty(el, 'scrollTop', { get: () => top, set: (v: number) => { top = v; }, configurable: true });
  el.scrollTo = ((o: ScrollToOptions) => { calls.push(o); }) as typeof el.scrollTo;
  const scrollTo = async (y: number) => act(async () => {
    top = y;
    el.dispatchEvent(new Event('scroll'));
    el.dispatchEvent(new Event('scrollend'));
  });
  // 2. the rail: a click goes down, a hover starts loading the page, a wheel is left to the browser
  await act(async () => { railButton().click(); });
  expect(rail).toBe(1);
  await act(async () => { railButton().dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); });
  expect(nears).toContain('page');
  nears.length = 0;
  await act(async () => { railButton().dispatchEvent(new WheelEvent('wheel', { deltaY: 30, bubbles: true, cancelable: true })); });
  expect(rail).toBe(1);
  expect(nears).toEqual([]);
  expect(views).toEqual([]);
  // 3. a notch down settles on the page with a smooth scroll of ours
  await scrollTo(100);
  expect(views).toEqual(['page']);
  expect(calls).toEqual([{ top: 800, behavior: 'smooth' }]);
  expect(nears).toContain('page');
  // 4. the glide arrives: nothing more to do
  await act(async () => root.render(draw('page', { to: 'chart', why: 'pill', n: 0 })));
  await scrollTo(800);
  expect(calls.length).toBe(1);
  expect(section('chart').hasAttribute('inert')).toBe(true);
  expect(section('page').hasAttribute('inert')).toBe(false);
  // 5. a peek up from the page returns
  await scrollTo(750);
  expect(views).toEqual(['page']);
  expect(calls).toEqual([{ top: 800, behavior: 'smooth' }, { top: 800, behavior: 'smooth' }]);
  // 6. a pull past the end of the page lands on the chart at once
  top = 800;
  await act(async () => root.render(draw('chart', { to: 'chart', why: 'bottom', n: 1 })));
  expect(top).toBe(0);
  expect(calls.length).toBe(2);
  // 7. the pill glides down to the page
  await act(async () => root.render(draw('page', { to: 'page', why: 'pill', n: 2 })));
  expect(calls[2]).toEqual({ top: 800, behavior: 'smooth' });
  await act(async () => root.unmount());
});
