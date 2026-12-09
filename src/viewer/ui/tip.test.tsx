/// <reference types="bun" />
/// <reference lib="esnext" />
// The shared tooltip (ui/Tip.tsx): How it is computed opens it on focus and closes it on Esc; it goes into the body, or
// into the ⤢ window that holds its line
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('How it is computed shows its formula in the shared tip on focus, Esc closes it', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { How } = await import('./HowCheck');
  document.body.innerHTML = '<div id="root"></div><div role="dialog" id="win"><div id="inwin"></div></div>';
  const root = createRoot(document.getElementById('root')!);
  const inWin = createRoot(document.getElementById('inwin')!);
  try {
    await act(async () => { root.render(<How><b>1 + 2</b> = 3</How>); inWin.render(<How>in the window</How>); });
    const [line, winLine] = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-how] button'));
    await act(async () => { line!.focus(); });
    const tip = document.querySelector<HTMLElement>('[data-how-tip]')!;
    expect(tip.getAttribute('role')).toBe('tooltip');
    expect(tip.parentElement).toBe(document.body);
    expect(tip.textContent).toBe('1 + 2 = 3');
    expect(line!.getAttribute('aria-describedby')).toBe(tip.id);
    expect(line!.getAttribute('aria-expanded')).toBe('true');
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(document.querySelector('[data-how-tip]')).toBeNull();
    // a line inside a ⤢ window: the tip lives in that window
    await act(async () => { winLine!.focus(); });
    expect(document.querySelector('[data-how-tip]')!.parentElement).toBe(document.getElementById('win'));
  } finally {
    await act(async () => { root.unmount(); inWin.unmount(); });
  }
});
