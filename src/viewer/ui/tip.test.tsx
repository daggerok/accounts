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
    const [line, winLine] = Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-how]'));
    // a tap gives the focus first: that alone opens nothing, the click after it does
    await act(async () => { line!.focus(); });
    expect(document.querySelector('[data-how-tip]')).toBeNull();
    await act(async () => { line!.click(); });
    expect(document.querySelector('[data-how-tip]')).not.toBeNull();
    await act(async () => { line!.click(); line!.blur(); });
    document.documentElement.setAttribute('data-keys', '');
    await act(async () => { line!.focus(); });
    expect(line!.getAttribute('aria-label')).toBe('How it is computed');
    expect(line!.textContent).toBe('?');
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
    document.documentElement.removeAttribute('data-keys');
    await act(async () => { root.unmount(); inWin.unmount(); });
  }
});
