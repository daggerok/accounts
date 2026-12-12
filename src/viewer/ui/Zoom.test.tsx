/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// A kept window stays drawn but hidden when closed, so its frames keep their state (the TradingView charts' zoom); a
// plain one goes away; neither is drawn before its first open
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { quietFrameRefusals } from '../app/quiet-frames';

// no animations here: the window opens and closes at once (Zoom's path for a browser without Element.animate); put back
// afterwards, the other test files share the same classes
let animate: unknown;
let loud: () => void = () => {};
beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  loud = quietFrameRefusals();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const proto = Element.prototype as unknown as { animate?: unknown };
  animate = proto.animate;
  proto.animate = undefined;
});
afterAll(() => {
  loud();
  (Element.prototype as unknown as { animate?: unknown }).animate = animate;
  GlobalRegistrator.unregister();
});

test('closed, a kept window stays hidden with its content, a plain one is gone', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Zoom } = await import('./Zoom');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const draw = (open: boolean, keep: boolean) => act(async () => root.render(<Zoom open={open} keep={keep} title="PG" onClose={() => undefined}><iframe data-frame title="chart" /></Zoom>));
  const win = () => document.querySelector<HTMLElement>('[data-chart-zoom]');

  await draw(false, true);
  expect(win()).toBeNull(); // never opened: nothing drawn, nothing loaded
  await draw(true, true);
  expect(win()?.style.visibility).toBe('');
  const frame = document.querySelector('[data-frame]');
  await draw(false, true);
  expect(win()?.dataset.parked).toBe('on');
  expect(win()?.style.visibility).toBe('hidden');
  expect(win()?.hasAttribute('inert')).toBe(true);
  expect(document.querySelector('[data-frame]')).toBe(frame); // the same frame, not a new one
  await draw(true, true);
  expect(win()?.dataset.parked).toBeUndefined();
  expect(win()?.style.visibility).toBe('');
  expect(document.querySelector('[data-frame]')).toBe(frame);
  // no longer the kept one (another window opened): closed, it goes away
  await draw(false, false);
  expect(win()).toBeNull();
  await act(async () => root.unmount());
});

test('every window is the full screen view (the Guide too, owner 2026-12-09; the columns window too, owner 2026-12-12)', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Zoom } = await import('./Zoom');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const panel = () => document.querySelector<HTMLElement>('[data-chart-zoom] > .card')!;
  await act(async () => root.render(<Zoom open title="Fidelity" onClose={() => undefined}><p>chart</p></Zoom>));
  expect(panel().className.split(' ')).toContain('h-full');
  expect(panel().className).toContain('w-full');
  expect(panel().className).not.toContain('max-w-');
  // it never scrolls as a whole: its body under the head takes the rest and scrolls itself
  expect(panel().className.split(' ')).toContain('overflow-hidden');
  const body = document.querySelector<HTMLElement>('[data-zoom-body]')!;
  expect(body.className.split(' ')).toEqual(expect.arrayContaining(['min-h-0', 'flex-1', 'overflow-auto']));
  expect(body.textContent).toBe('chart');
  await act(async () => root.unmount());
});

test('zoomOpen: a parked ticker window is not an open window, a shown one is (review finding UX2)', async () => {
  const { zoomOpen } = await import('../app/overlay');
  document.body.innerHTML = '';
  expect(zoomOpen(document)).toBe(false);
  document.body.innerHTML = '<div role="dialog" data-chart-zoom data-parked="on"></div>';
  expect(zoomOpen(document)).toBe(false);
  document.body.innerHTML = '<div role="dialog" data-chart-zoom data-parked="on"></div><div role="dialog" data-chart-zoom></div>';
  expect(zoomOpen(document)).toBe(true);
});

test('focusOn: a mouse puts the cursor into the search field when the window opens, a touch screen keeps it on ✕', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Zoom } = await import('./Zoom');
  const mm = window.matchMedia;
  const fine = async (on: boolean) => {
    window.matchMedia = ((q: string) => ({ matches: on && q === '(pointer: fine)' })) as unknown as typeof window.matchMedia;
    document.body.innerHTML = '<div id="root"></div>';
    const root = createRoot(document.getElementById('root')!);
    await act(async () => root.render(<Zoom open title="PG" onClose={() => undefined} focusOn="[data-q]"><input data-q /></Zoom>));
    const at = document.activeElement as HTMLElement;
    const found = at.hasAttribute('data-q');
    await act(async () => root.unmount());
    return found;
  };
  expect(await fine(true)).toBe(true);
  expect(await fine(false)).toBe(false);
  window.matchMedia = mm;
});
