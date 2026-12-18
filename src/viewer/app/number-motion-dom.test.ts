/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The number motion on the page: a text that becomes another number of its shape counts to it and flashes; a stream of
// changes, a chart, another shape and the first draw show the new text at once
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

let start: typeof import('./number-motion-dom').startNumberMotion;

beforeAll(async () => {
  GlobalRegistrator.register({ url: 'http://localhost:1246/' });
  // the system setting is not under test: motion is on, whatever the DOM library answers for the media query
  (globalThis as { matchMedia?: unknown }).matchMedia = () => ({ matches: false });
  ({ startNumberMotion: start } = await import('./number-motion-dom'));
});
afterAll(() => GlobalRegistrator.unregister());

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('a changed number counts to its new value and flashes up', async () => {
  const el = document.createElement('div');
  el.textContent = '$1,000.00';
  document.body.appendChild(el);
  const stop = start(document.body);
  el.firstChild!.nodeValue = '$2,000.00';
  for (let i = 0; i < 20 && !el.classList.contains('num-up'); i++) await wait(25);
  expect(el.classList.contains('num-up')).toBe(true);
  await wait(900);
  expect(el.textContent).toBe('$2,000.00');
  stop();
  el.remove();
});

test('another shape, a chart and a data-no-motion cell show the new text at once with no flash', async () => {
  const stop = start(document.body);
  const a = document.createElement('div');
  a.textContent = '$5.00';
  const b = document.createElement('div');
  b.setAttribute('data-chart', '');
  b.textContent = '$5.00';
  const c = document.createElement('div');
  c.setAttribute('data-no-motion', '');
  c.textContent = '$5.00';
  document.body.append(a, b, c);
  a.firstChild!.nodeValue = '+3.84%';
  b.firstChild!.nodeValue = '$9.00';
  c.firstChild!.nodeValue = '$9.00';
  await wait(30);
  expect([a, b, c].map((n) => n.textContent)).toEqual(['+3.84%', '$9.00', '$9.00']);
  expect([a, b, c].some((n) => n.classList.contains('num-up') || n.classList.contains('num-down'))).toBe(false);
  stop();
  [a, b, c].forEach((n) => n.remove());
});
