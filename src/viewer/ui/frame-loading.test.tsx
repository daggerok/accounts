/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The overlay over a frame while it loads (ui/FrameLoading.tsx): a status with the spinner alone while loading (its line
// for a screen reader only), the line alone and seen for no data or a failure, nothing once ready; nothing in it takes the focus
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('loading draws the spinner with its line hidden, empty and error the line alone and seen, ready nothing', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { FrameLoading } = await import('./FrameLoading');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const status = () => document.querySelector<HTMLElement>('[role=status]');
  await act(async () => root.render(<FrameLoading state="loading" text="Loading ZZZQ…" />));
  expect(status()?.getAttribute('aria-live')).toBe('polite');
  expect(status()?.textContent).toBe('Loading ZZZQ…');
  expect(document.querySelector('.frame-spinner')).not.toBeNull();
  // the words for a screen reader only: in the status, visually hidden
  expect(status()?.querySelector('.sr-only')?.textContent).toBe('Loading ZZZQ…');
  expect(status()?.querySelector('a,button,input,[tabindex]')).toBeNull();
  await act(async () => root.render(<FrameLoading state="empty" text="No data for ZZZQ" />));
  expect(status()?.textContent).toBe('No data for ZZZQ');
  expect(status()?.querySelector('.sr-only')).toBeNull();
  expect(document.querySelector('.frame-spinner')).toBeNull();
  await act(async () => root.render(<FrameLoading state="error" text="Could not load ZZZQ" />));
  expect(status()?.dataset.frameLoading).toBe('error');
  expect(status()?.querySelector('.sr-only')).toBeNull();
  await act(async () => root.render(<FrameLoading state="ready" text="Loading ZZZQ…" />));
  expect(status()).toBeNull();
  await act(async () => root.unmount());
});
