/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { revealScrollbars } from './scrollbars';

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());

test('a box shows its scrollbar while it scrolls and 3 s after the last scroll, the page itself too', () => {
  // a hand-run clock: the timers fire only when the test says so
  let now = 0;
  const due: Array<{ at: number; fn: () => void; id: number }> = [];
  let id = 0;
  const set = ((fn: () => void, ms: number) => { id += 1; due.push({ at: now + ms, fn, id }); return id; }) as unknown as typeof setTimeout;
  const clear = ((n: number) => { const i = due.findIndex((d) => d.id === n); if (i >= 0) due.splice(i, 1); }) as unknown as typeof clearTimeout;
  const tick = (ms: number) => { now += ms; due.filter((d) => d.at <= now).forEach((d) => { due.splice(due.indexOf(d), 1); d.fn(); }); };
  const box = document.createElement('div');
  document.body.appendChild(box); // drawn after the listener came: still counted
  const stop = revealScrollbars(document, 3000, { set, clear });
  box.dispatchEvent(new Event('scroll'));
  expect(box.classList.contains('is-scrolling')).toBe(true);
  tick(2000);
  box.dispatchEvent(new Event('scroll')); // still scrolling: the 3 s start again
  tick(2500);
  expect(box.classList.contains('is-scrolling')).toBe(true);
  tick(600);
  expect(box.classList.contains('is-scrolling')).toBe(false);
  document.dispatchEvent(new Event('scroll'));
  expect(document.documentElement.classList.contains('is-scrolling')).toBe(true);
  stop();
  box.dispatchEvent(new Event('scroll'));
  expect(box.classList.contains('is-scrolling')).toBe(false); // the listener is gone
});

test('the stylesheet hides idle scrollbars without taking their room away and paints a scrolling one', () => {
  const css = readFileSync(join(__dirname, '..', 'index.css'), 'utf8');
  expect(css).toMatch(/\*\s*\{\s*scrollbar-color:\s*transparent transparent;?\s*\}/);
  expect(css).toMatch(/\.is-scrolling\s*\{\s*scrollbar-color:\s*var\(--scroll-thumb\) transparent;?\s*\}/);
  expect(css).not.toMatch(/\*\s*\{[^}]*scrollbar-width/); // the width stays as it was: nothing moves
});

test('the real timers work when called through the default (a method call of setTimeout throws in a browser)', async () => {
  const box = document.createElement('div');
  document.body.appendChild(box);
  const stop = revealScrollbars(document, 20);
  box.dispatchEvent(new Event('scroll'));
  expect(box.classList.contains('is-scrolling')).toBe(true);
  await new Promise((r) => setTimeout(r, 60));
  expect(box.classList.contains('is-scrolling')).toBe(false);
  stop();
});

test('the time is read at each scroll, so a new choice in ⚙️ Settings holds at once', () => {
  const asked: number[] = [];
  const set = ((_fn: () => void, ms: number) => { asked.push(ms); return asked.length; }) as unknown as typeof setTimeout;
  const clear = (() => undefined) as unknown as typeof clearTimeout;
  let seconds = 3;
  const box = document.createElement('div');
  document.body.appendChild(box);
  const stop = revealScrollbars(document, () => seconds * 1000, { set, clear });
  box.dispatchEvent(new Event('scroll'));
  seconds = 10;
  box.dispatchEvent(new Event('scroll'));
  expect(asked).toEqual([3000, 10000]);
  stop();
});
