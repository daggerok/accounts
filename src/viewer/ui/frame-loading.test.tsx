/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The overlay over a frame while it loads (ui/FrameLoading.tsx): a status with a spinner and its line while loading, the
// line alone for no data or a failure, nothing once ready; nothing in it takes the focus
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('loading draws a spinner and its line, empty and error the line alone, ready nothing', async () => {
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
  expect(status()?.querySelector('a,button,input,[tabindex]')).toBeNull();
  await act(async () => root.render(<FrameLoading state="empty" text="No data for ZZZQ" />));
  expect(status()?.textContent).toBe('No data for ZZZQ');
  expect(document.querySelector('.frame-spinner')).toBeNull();
  await act(async () => root.render(<FrameLoading state="error" text="Could not load ZZZQ" />));
  expect(status()?.dataset.frameLoading).toBe('error');
  await act(async () => root.render(<FrameLoading state="ready" text="Loading ZZZQ…" />));
  expect(status()).toBeNull();
  await act(async () => root.unmount());
});
