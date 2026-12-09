/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// What waits for its chart (owner 2026-12-09: "leave only spinners and then everything is ready - fade in each part"): the
// borders between the charts (ui/SplitPanes.tsx) and a chart's ⤢ (ui/PaneButton.tsx) keep their place in the page but wait
// (index.css .until-ready[data-waiting]: not seen, not reached by Tab) until ready, then show
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1238/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('the borders wait until every chart has shown, and are there all along', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { SplitPanes } = await import('./SplitPanes');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const draw = (ready?: boolean) => root.render(
    <SplitPanes dir="across" sizes={[]} onChange={() => {}} label="Sizes" ready={ready}><div>a</div><div>b</div><div>c</div></SplitPanes>,
  );
  const handles = () => Array.from(document.querySelectorAll<HTMLElement>('[data-split-handle]'));
  await act(async () => draw(false));
  expect(handles()).toHaveLength(2);
  expect(handles().every((h) => h.classList.contains('until-ready') && h.hasAttribute('data-waiting'))).toBe(true);
  await act(async () => draw(true));
  expect(handles()).toHaveLength(2);
  expect(handles().some((h) => h.hasAttribute('data-waiting'))).toBe(false);
  // no `ready` given (other users of the split): shown at once
  await act(async () => draw());
  expect(handles().some((h) => h.hasAttribute('data-waiting'))).toBe(false);
  await act(async () => root.unmount());
});

test('a chart\'s ⤢ waits for its chart, then is a button with its label', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { PaneButton } = await import('./PaneButton');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  let clicks = 0;
  const draw = (ready: boolean) => root.render(<PaneButton ready={ready} label="Only this chart" onClick={() => { clicks += 1; }} data-tv-focus="D">⤢</PaneButton>);
  const button = () => document.querySelector<HTMLButtonElement>('[data-tv-focus="D"]')!;
  await act(async () => draw(false));
  expect(button().hasAttribute('data-waiting')).toBe(true);
  expect(button().classList.contains('until-ready')).toBe(true);
  await act(async () => draw(true));
  expect(button().hasAttribute('data-waiting')).toBe(false);
  expect(button().getAttribute('aria-label')).toBe('Only this chart');
  expect(button().title).toBe('Only this chart');
  button().click();
  expect(clicks).toBe(1);
  await act(async () => root.unmount());
});
