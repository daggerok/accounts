/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Fundamentals window as a deck (ui/FundDeck.tsx): the view not shown is inert and hidden, the rail under the charts
// goes down to the page on a click and a wheel down only, its hover starts loading the page; a new view swaps at once
// (no animations here: FundDeck's path for a browser without Element.animate, put back after)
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

test('the deck shows one view, the rail goes down to the page, a new view swaps the two', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { FundDeck } = await import('./FundDeck');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  let rail = 0;
  let warm = 0;
  const draw = (view: 'chart' | 'page', why: 'pill' | 'rail') => (
    <FundDeck view={view} why={why} chart={<div id="c" />} page={<div id="p" />} boxRef={null}
      onRail={() => { rail += 1; }} onWarm={() => { warm += 1; }} railLabel="Fundamentals" railTitle="Down to the fundamentals page" />
  );
  const section = (name: string) => document.querySelector<HTMLElement>(`[data-deck="${name}"]`)!;
  const railButton = () => document.querySelector<HTMLButtonElement>('[data-deck-rail]')!;
  await act(async () => root.render(draw('chart', 'pill')));
  expect(document.querySelector<HTMLElement>('[data-fund-deck]')?.dataset.fundDeck).toBe('chart');
  expect(section('page').hasAttribute('inert')).toBe(true);
  expect(section('page').style.visibility).toBe('hidden');
  expect(section('chart').hasAttribute('inert')).toBe(false);
  expect(section('chart').style.visibility).toBe('');
  expect(section('chart').querySelector('#c')).not.toBeNull();
  expect(section('page').querySelector('#p')).not.toBeNull();
  expect(railButton().textContent).toBe('Fundamentals ↓');
  expect(railButton().getAttribute('aria-label')).toBe('Down to the fundamentals page');
  await act(async () => { railButton().click(); });
  expect(rail).toBe(1);
  await act(async () => { railButton().dispatchEvent(new WheelEvent('wheel', { deltaY: 30, bubbles: true })); });
  expect(rail).toBe(2);
  await act(async () => { railButton().dispatchEvent(new WheelEvent('wheel', { deltaY: -30, bubbles: true })); });
  expect(rail).toBe(2);
  // React's pointerenter comes from pointerover
  await act(async () => { railButton().dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); });
  expect(warm).toBeGreaterThan(0);
  await act(async () => root.render(draw('page', 'rail')));
  expect(document.querySelector<HTMLElement>('[data-fund-deck]')?.dataset.fundDeck).toBe('page');
  expect(section('chart').hasAttribute('inert')).toBe(true);
  expect(section('chart').style.visibility).toBe('hidden');
  expect(section('page').hasAttribute('inert')).toBe(false);
  expect(section('page').style.visibility).toBe('');
  await act(async () => root.unmount());
});
