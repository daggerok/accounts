/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// useTheme drawn on happy-dom: another tab's storage event is followed and never written back, and a child effect that
// depends on `dark` already sees the class on <html> (the order the charts need to read their CSS variables)
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const mq = (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
  window.matchMedia = mq as unknown as typeof window.matchMedia;
  globalThis.matchMedia = window.matchMedia;
});
afterAll(() => GlobalRegistrator.unregister());

const wait = () => new Promise((r) => setTimeout(r, 5));

test('storage event: dark of another tab is followed, a foreign key ignored, a removed key is system, nothing is written', async () => {
  const { act, useEffect } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { useTheme } = await import('./useTheme');
  const { ThemeButton } = await import('./IconButtons');
  const seen: boolean[] = [];
  const Probe = () => {
    const theme = useTheme();
    // a child effect on `dark`: the class of <html> is already right when it runs
    useEffect(() => { seen.push(document.documentElement.classList.contains('dark') === theme.dark); }, [theme.dark]);
    return <ThemeButton theme={theme} />;
  };
  localStorage.setItem('accounts-theme', 'light');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Probe />));
  const button = () => document.querySelector<HTMLElement>('[data-theme-button]')!;
  const send = (key: string, newValue: string | null) => act(async () => { window.dispatchEvent(new StorageEvent('storage', { key, newValue })); await wait(); });
  expect(button().getAttribute('data-theme-button')).toBe('light');
  await send('accounts-theme', 'dark');
  expect(document.documentElement.classList.contains('dark')).toBe(true);
  expect(document.documentElement.dataset.themeMode).toBe('dark');
  expect(button().getAttribute('data-theme-button')).toBe('dark');
  expect(localStorage.getItem('accounts-theme')).toBe('light');
  await send('other-theme', 'light');
  expect(button().getAttribute('data-theme-button')).toBe('dark');
  await send('accounts-theme', null);
  expect(button().getAttribute('data-theme-button')).toBe('system');
  expect(document.documentElement.classList.contains('dark')).toBe(false);
  await act(async () => button().click());
  expect(button().getAttribute('data-theme-button')).toBe('light');
  expect(localStorage.getItem('accounts-theme')).toBe('light');
  expect(seen.length).toBeGreaterThan(1);
  expect(seen.every(Boolean)).toBe(true);
  await act(async () => root.unmount());
});
