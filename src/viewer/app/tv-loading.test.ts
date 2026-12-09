/// <reference types="bun" />
/// <reference lib="dom" />
/// <reference lib="esnext" />
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { quietFrameRefusals } from './quiet-frames';

let loud: () => void = () => {};

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/', settings: { disableIframePageLoading: true } });
  loud = quietFrameRefusals();
});
afterAll(async () => {
  loud();
  await GlobalRegistrator.unregister();
});

test('a frame put into the chart box stays invisible until it has loaded, then shows', async () => {
  const { hideUntilLoaded, tvCard } = await import('./tv-chart');
  const box = document.createElement('div');
  document.body.appendChild(box);
  const stop = hideUntilLoaded(box);
  // tv.js adds its frame some time after the box exists
  const frame = document.createElement('iframe');
  box.appendChild(document.createElement('div')).appendChild(frame);
  await new Promise((r) => setTimeout(r, 0));
  expect(frame.style.opacity).toBe('0');
  frame.dispatchEvent(new Event('load'));
  expect(frame.style.opacity).toBe('1');
  // a frame already shown is never hidden again
  box.appendChild(document.createElement('span'));
  await new Promise((r) => setTimeout(r, 0));
  expect(frame.style.opacity).toBe('1');
  stop();
  const late = document.createElement('iframe');
  box.appendChild(late);
  await new Promise((r) => setTimeout(r, 0));
  expect(late.style.opacity).toBe('');
  // a frame whose load never comes shows after the longest wait
  const box2 = document.createElement('div');
  document.body.appendChild(box2);
  const stop2 = hideUntilLoaded(box2, 5);
  const silent = document.createElement('iframe');
  box2.appendChild(silent);
  await new Promise((r) => setTimeout(r, 0));
  expect(silent.style.opacity).toBe('0');
  await new Promise((r) => setTimeout(r, 20));
  expect(silent.style.opacity).toBe('1');
  stop2();
  // the box under the frame has the chart's own card colour in each theme
  expect([tvCard(true), tvCard(false)]).toEqual(['#0f172a', '#ffffff']);
});

test('the box hears when its chart shows, once, so its loading overlay can go', async () => {
  const { hideUntilLoaded } = await import('./tv-chart');
  const box = document.createElement('div');
  document.body.appendChild(box);
  let shown = 0;
  const stop = hideUntilLoaded(box, 5, () => { shown += 1; });
  const frame = document.createElement('iframe');
  box.appendChild(frame);
  await new Promise((r) => setTimeout(r, 0));
  expect(shown).toBe(0);
  frame.dispatchEvent(new Event('load'));
  expect(shown).toBe(1);
  // the longest wait after the load changes nothing
  await new Promise((r) => setTimeout(r, 20));
  expect(shown).toBe(1);
  stop();
});
