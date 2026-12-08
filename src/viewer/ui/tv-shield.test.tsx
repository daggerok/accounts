/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The shield over a TradingView chart (ui/TvShield.tsx): up by default, a wheel down on it goes to the page and never
// scrolls the window, a wheel up does nothing; a click takes it down; the pointer seen outside the chart, Esc or a new
// view; the switch of the window's head (on) takes it away with its hint and brings it back bring it back
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('the shield sends a wheel down to the page, goes down on a click and comes back outside the chart, on Esc and on a new view', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { TvShield } = await import('./TvShield');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  let page = 0;
  const draw = (view: string, on = true) => <div id="chart" style={{ position: 'relative' }}><TvShield on={on} onPage={() => { page += 1; }} hint="Click the chart to zoom with the wheel" resetOn={view} /></div>;
  const shield = () => document.querySelector<HTMLElement>('[data-tv-shield]');
  const wheel = (deltaY: number): WheelEvent => { const e = new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }); shield()!.dispatchEvent(e); return e; };
  const press = async () => act(async () => { shield()!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 })); });
  await act(async () => root.render(draw('chart')));
  expect(shield()).not.toBeNull();
  expect(shield()!.querySelector('[data-tv-shield-hint]')?.textContent).toBe('Click the chart to zoom with the wheel');
  // only for a mouse or a trackpad
  expect(shield()!.className).toContain('[@media(pointer:fine)]:block');
  const down = wheel(30);
  expect(page).toBe(1);
  expect(down.defaultPrevented).toBe(true);
  const up = wheel(-30);
  expect(page).toBe(1);
  expect(up.defaultPrevented).toBe(true);
  await press();
  expect(shield()).toBeNull();
  // happy-dom lays nothing out, so the chart's box is 0,0..0,0: a move at its corner is inside, one away from it outside
  await act(async () => { document.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 0, clientY: 0 })); });
  expect(shield()).toBeNull();
  await act(async () => { document.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 400, clientY: 300 })); });
  expect(shield()).not.toBeNull();
  await press();
  expect(shield()).toBeNull();
  await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
  expect(shield()).not.toBeNull();
  await press();
  await act(async () => root.render(draw('page')));
  expect(shield()).not.toBeNull();
  // switched off: no shield and no hint, a click or a move outside never brings it; switched on again: up
  await act(async () => root.render(draw('page', false)));
  expect(shield()).toBeNull();
  expect(document.querySelector('[data-tv-shield-hint]')).toBeNull();
  await act(async () => { document.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 400, clientY: 300 })); });
  expect(shield()).toBeNull();
  await act(async () => root.render(draw('page', true)));
  expect(shield()).not.toBeNull();
  await act(async () => root.unmount());
});
