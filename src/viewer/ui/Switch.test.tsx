/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The on/off switch (workspace patterns/switch-toggle): both forms carry role switch and aria-checked, the standalone pill
// switches as a whole with the track as decoration, a click on mixed turns it on, a disabled one never asks for a change,
// and a click on a nested one never reaches the chip around it
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

async function draw(node: React.ReactNode) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(node));
  const click = async (el: Element) => act(async () => { (el as HTMLElement).click(); });
  return { root, click, act };
}

test('standalone: the whole pill is the switch, the track is decoration, a click flips it', async () => {
  const { Switch } = await import('./Switch');
  const seen: boolean[] = [];
  const { click } = await draw(<Switch checked={false} onChange={(v) => seen.push(v)}>log in by itself</Switch>);
  const button = document.querySelector('button')!;
  expect(button.getAttribute('role')).toBe('switch');
  expect(button.getAttribute('aria-checked')).toBe('false');
  expect(button.getAttribute('aria-label')).toBeNull();
  expect(button.textContent).toBe('log in by itself');
  expect(button.querySelector('[data-switch-track]')!.getAttribute('aria-hidden')).toBe('true');
  expect(button.querySelector('[data-switch-knob]')!.className).toContain('left-[0.1875rem]');
  expect(button.className).toContain('keys-focus:outline-2');
  expect(button.className.split(' ')).toContain('hit');
  await click(button);
  expect(seen).toEqual([true]);
});

test('on: the knob at the right, a click turns it off', async () => {
  const { Switch } = await import('./Switch');
  const seen: boolean[] = [];
  const { click } = await draw(<Switch checked onChange={(v) => seen.push(v)}>on</Switch>);
  const button = document.querySelector('button')!;
  expect(button.getAttribute('aria-checked')).toBe('true');
  expect(button.querySelector('[data-switch-knob]')!.className).toContain('left-[calc(100%-0.6875rem)]');
  expect(button.querySelector('[data-switch-track]')!.className).toContain('bg-current/30');
  await click(button);
  expect(seen).toEqual([false]);
});

test('mixed: knob in the middle, aria-checked false, a click turns it on', async () => {
  const { Switch } = await import('./Switch');
  const seen: boolean[] = [];
  const { click } = await draw(<Switch checked mixed onChange={(v) => seen.push(v)}>All</Switch>);
  const button = document.querySelector('button')!;
  expect(button.getAttribute('aria-checked')).toBe('false');
  expect(button.hasAttribute('data-mixed')).toBe(true);
  expect(button.querySelector('[data-switch-knob]')!.className).toContain('left-[calc(50%-0.25rem)]');
  await click(button);
  expect(seen).toEqual([true]);
});

test('disabled: the attribute and the look, no change asked', async () => {
  const { Switch } = await import('./Switch');
  const seen: boolean[] = [];
  const { click } = await draw(<Switch checked={false} disabled onChange={(v) => seen.push(v)}>off</Switch>);
  const button = document.querySelector('button')!;
  expect(button.disabled).toBe(true);
  expect(button.className).toContain('disabled:opacity-50');
  expect(button.className).toContain('disabled:cursor-not-allowed');
  await click(button);
  expect(seen).toEqual([]);
});

test('nested: the track is the button, named by its label, a click stays out of the chip', async () => {
  const { Switch } = await import('./Switch');
  const seen: boolean[] = [];
  const chip: string[] = [];
  const { click } = await draw(
    <div role="button" tabIndex={0} onClick={() => chip.push('chip')}>
      <Switch checked={false} label="Show split" onChange={(v) => seen.push(v)} />
      <span>Net</span>
    </div>,
  );
  const button = document.querySelector('[role=switch]')!;
  expect(button.getAttribute('aria-label')).toBe('Show split');
  expect(button.textContent).toBe('');
  await click(button);
  expect(seen).toEqual([true]);
  expect(chip).toEqual([]);
});
