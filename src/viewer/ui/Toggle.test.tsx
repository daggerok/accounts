/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The two-way switch is built like a row of Pills (owner 2026-12-03: "same font size / high"): the same padding and text
// size, icons in place of glyphs, a click flips it
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('the switch has the track of the pills, draws icon choices and flips on a click', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Toggle } = await import('./Toggle');
  const { TRACK } = await import('./Pills');
  const { BarsIcon, PieIcon } = await import('./icons');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const seen: string[] = [];
  await act(async () => root.render(<Toggle value="pie" label="Chart view" a={{ value: 'pie', text: <PieIcon />, title: 'Show as donut' }}
    b={{ value: 'bars', text: <BarsIcon />, title: 'Show as bars' }} onChange={(v) => seen.push(v)} />));
  const button = document.querySelector<HTMLButtonElement>('[data-toggle]')!;
  // no fixed height: as tall as a pill row, from the same padding (TRACK p-0.5, a segment py-0.5) and text size
  expect(button.className).not.toContain('h-[');
  for (const c of ['p-0.5', 'rounded-xl']) {
    expect(TRACK.split(' ')).toContain(c);
    expect(button.className.split(' ')).toContain(c);
  }
  expect(button.className.split(' ')).toContain('text-xs');
  const choices = button.querySelectorAll(':scope > span:not([aria-hidden])');
  expect(choices).toHaveLength(2);
  choices.forEach((s) => {
    expect(s.className.split(' ')).toContain('py-0.5');
    expect(s.querySelector('svg')).not.toBeNull();
  });
  expect(button.getAttribute('aria-checked')).toBe('false');
  expect(button.title).toBe('Show as bars');
  await act(async () => button.click());
  expect(seen).toEqual(['bars']);
  await act(async () => root.unmount());
});

test('disabled: dimmed, the hint is its tooltip, a click changes nothing; without it the switch is as before', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Toggle } = await import('./Toggle');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const seen: string[] = [];
  const draw = (disabled?: boolean) => act(async () => root.render(<Toggle value="line" label="Chart view" disabled={disabled} hint="Not enough history for candles"
    a={{ value: 'line', text: 'L', title: 'Show the line' }} b={{ value: 'candles', text: 'C', title: 'Show candles' }} onChange={(v) => seen.push(v)} />));
  await draw(true);
  const button = document.querySelector<HTMLButtonElement>('[data-toggle]')!;
  expect(button.getAttribute('aria-disabled')).toBe('true');
  expect(button.disabled).toBe(false);
  expect(button.title).toBe('Not enough history for candles');
  expect(button.className.split(' ')).toEqual(expect.arrayContaining(['cursor-not-allowed', 'opacity-50']));
  expect(button.className.split(' ')).not.toContain('cursor-pointer');
  await act(async () => button.click());
  expect(seen).toEqual([]);
  await draw(false);
  expect(button.hasAttribute('aria-disabled')).toBe(false);
  expect(button.title).toBe('Show candles');
  expect(button.className.split(' ')).toContain('cursor-pointer');
  expect(button.className).not.toContain('opacity-50');
  await act(async () => button.click());
  expect(seen).toEqual(['candles']);
  await act(async () => root.unmount());
});
